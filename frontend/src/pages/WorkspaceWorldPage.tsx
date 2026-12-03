import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { Compass, Footprints, Maximize2, Minimize2, RotateCcw, RotateCw, X } from "lucide-react";
import type { DiscussionResponse, GameSession, GroupContributions, KnowledgeGaps, WorkspaceNoteResponse } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { WorkspaceTabs } from "@/components/shared/WorkspaceTabs";
import { useAuthMe } from "@/features/auth/useAuth";
import { useNotebook, useSources } from "@/features/notebooks/queries";
import type { WorldHandle } from "@/features/world/WorldScene";
import { stationHref, STATIONS, type Station } from "@/features/world/worldLayout";
import { useWorldPresence } from "@/features/world/useWorldPresence";
import { api } from "@/lib/api";
import { BookReader } from "@/features/world/BookReader";
import { RoomScreen } from "@/features/world/RoomScreen";
import { suggestStudy } from "@/features/world/recommend";
import { TOUR_DONE_KEY, WorldTour } from "@/features/world/WorldTour";

const WorldScene = lazy(() => import("@/features/world/WorldScene"));
const LessonStage = lazy(() => import("@/features/world/LessonStage"));

export function WorkspaceWorldPage() {
  const { notebookId = "" } = useParams();
  const navigate = useNavigate();
  const notebook = useNotebook(notebookId);
  const auth = useAuthMe();
  const sources = useSources(notebookId);
  const notes = useQuery({ queryKey: ["notebooks", notebookId, "room", "notes"], queryFn: () => api<WorkspaceNoteResponse[]>(`/notebooks/${notebookId}/notes`), enabled: Boolean(notebookId) });
  const talk = useQuery({ queryKey: ["notebooks", notebookId, "room", "discussion"], queryFn: () => api<DiscussionResponse>(`/notebooks/${notebookId}/discussion`), enabled: Boolean(notebookId) });
  const contributions = useQuery({ queryKey: ["notebooks", notebookId, "room", "contributions"], queryFn: () => api<GroupContributions>(`/notebooks/${notebookId}/contributions`), enabled: Boolean(notebookId) });
  const [picked, setPicked] = useState("");
  const [lesson, setLesson] = useState<Station | null>(null);
  const [screen, setScreen] = useState<{ href: string; title: string } | null>(null);
  const [gameError, setGameError] = useState("");
  const [starting, setStarting] = useState(false);
  const gaps = useQuery({ queryKey: ["notebooks", notebookId, "gaps"], queryFn: () => api<KnowledgeGaps>(`/notebooks/${notebookId}/gaps`), enabled: Boolean(notebookId) });
  const [near, setNear] = useState<Station | null>(null);
  const [follow, setFollow] = useState(true);
  const [failed, setFailed] = useState(false);
  const handle = useRef<WorldHandle | null>(null);
  const [panel, setPanel] = useState<Station | null>(null);
  const [wide, setWide] = useState(false);
  // the tour starts by itself on the first visit, and can be replayed from the corner button
  const [touring, setTouring] = useState(() => typeof localStorage !== "undefined" && !localStorage.getItem(TOUR_DONE_KEY));

  // full screen is a fixed layer (dialogs keep working); the browser's own full screen is added where allowed
  const toggleWide = () => {
    const nextWide = !wide;
    setWide(nextWide);
    if (nextWide) void document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    const sync = () => { if (!document.fullscreenElement) setWide(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setPanel(null); handle.current?.leave(); setWide(false); } };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", escape);
    return () => { document.removeEventListener("fullscreenchange", sync); window.removeEventListener("keydown", escape); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);

  const presence = useWorldPresence(notebookId, Boolean(auth.data && notebook.data && notebook.data.isMember !== false && !failed));

  if (notebook.data?.isMember === false) return <ErrorState message="Ruang 3D tersedia untuk anggota workspace." />;
  if (notebook.isPending || auth.isPending) return <LoadingState label="Menyiapkan ruang 3D…" />;
  if (notebook.isError) return <ErrorState message={notebook.error.message} onRetry={() => void notebook.refetch()} />;

  const go = (station: Station) => navigate(stationHref(notebookId, station));
  const hasDoor = (station: Station) => station.key === "game" || station.key === "companion";
  // every corner first brings the camera over; rooms with a door are walked into
  const isLesson = (station: Station) => station.key === "companion" || station.key === "class";
  const open = (station: Station) => {
    if (failed || !handle.current) return go(station);
    setPanel(null);
    setPicked("");
    setScreen(null);
    handle.current.leave();
    if (hasDoor(station)) {
      handle.current.enter(station);
      return;
    }
    if (isLesson(station)) return setLesson(station);
    handle.current.focus(station);
    setPanel(station);
  };
  const entered = (station: Station) => {
    if (isLesson(station)) return setLesson(station);
    handle.current?.focus(station);
    setPanel(station);
  };
  const leave = () => { setPanel(null); setPicked(""); setScreen(null); handle.current?.leave(); };
  const startGame = async (type?: string) => {
    if (starting) return;
    setStarting(true);
    setGameError("");
    const suggestion = suggestStudy(gaps.data?.gaps ?? []);
    try {
      const session = await api<GameSession>(`/notebooks/${notebookId}/sessions`, { method: "POST", body: JSON.stringify({ mode: "solo", rounds: 3, ...(type ? { gameTypes: [type] } : suggestion.gameTypes ? { gameTypes: suggestion.gameTypes, focusTopic: suggestion.topic } : {}) }) });
      setScreen({ href: `/game/${notebookId}/sessions/${session.id}`, title: "Arena game" });
    } catch (error) {
      setGameError(error instanceof Error ? error.message : "Sesi belum bisa dibuat.");
    } finally {
      setStarting(false);
    }
  };
  const pick = (id: string) => (id.startsWith("game:") ? void startGame(id.slice(5)) : setPicked(id));
  const content = {
    sources: (sources.data ?? []).filter((source) => source.status === "ready").map((source) => ({ id: source.id, title: source.title, kind: source.kind })),
    notes: (Array.isArray(notes.data) ? notes.data : []).map((note) => ({ id: note.id, title: note.title })),
    messages: (talk.data?.messages ?? []).map((message) => ({ id: message.id, author: message.authorName, body: message.body })),
    members: (contributions.data?.members ?? []).map((member) => ({ name: member.name, score: member.sourcesAdded + member.questionsAsked + member.quizzesTaken + member.assignmentsDone })),
  };
  const pickedTitle = content.sources.find((source) => source.id === picked)?.title;

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={notebook.data.title} title="Ruang 3D" description="WASD atau panah untuk jalan, spasi untuk lompat, seret untuk memutar kamera, klik Bubi untuk ngobrol, E untuk masuk." />
      <WorkspaceTabs notebookId={notebookId} />
      {!presence.online && !failed && <p className="text-sm text-muted-foreground" role="status">Posisi pemain lain belum tersambung. Sedang mencoba lagi.</p>}
      {lesson && (
        <Suspense fallback={<LoadingState label="Memasuki kelas…" />}>
          <LessonStage notebookId={notebookId} onLeave={() => { setLesson(null); leave(); }} sources={content.sources} />
        </Suspense>
      )}
      {failed ? (
        <p className="rounded-2xl bg-muted p-4 text-sm">Perangkat ini tidak bisa menampilkan 3D. Pakai tombol di bawah untuk membuka tiap bagian.</p>
      ) : (
        <div data-world className={wide ? "fixed inset-0 z-50 bg-secondary" : "relative h-[68vh] min-h-96 overflow-hidden rounded-3xl border"}>
          <Suspense fallback={<LoadingState label="Membangun ruangan…" />}>
            <WorldScene activeLesson={lesson} content={content} follow={follow} onPick={pick} userId={auth.data?.id ?? ""} players={presence.players} pose={presence.pose} handle={handle} onEntered={entered} onFail={() => setFailed(true)} onNear={setNear} onOpen={open} covered={Boolean(screen)} screenStatus={starting ? "Menyusun soal…" : gameError ? "Coba lagi" : ""} />
          </Suspense>
          <Button className="absolute left-3 top-3 z-10" onClick={toggleWide} size="sm" type="button" variant="outline">{wide ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}{wide ? "Kecilkan" : "Layar penuh"}</Button>
          {touring && !lesson && !screen && <WorldTour onDone={() => setTouring(false)} onShow={(station) => { setPanel(null); setPicked(""); if (station) handle.current?.focus(station); else handle.current?.leave(); }} />}
          {wide && !touring && (
            <nav aria-label="Pergi ke" className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap justify-center gap-2">
              {STATIONS.map((station) => <Button key={station.key} onClick={() => open(station)} size="sm" type="button" variant="outline">{station.label}</Button>)}
            </nav>
          )}
          <div className="absolute right-3 top-3 z-10 flex gap-2">
            <Button onClick={() => setTouring(true)} size="sm" type="button" variant="outline"><Compass aria-hidden="true" />Tur singkat</Button>
            <Button aria-label="Putar kamera ke kiri" onClick={(event) => event.currentTarget.closest("[data-world]")?.querySelector("canvas")?.parentElement?.dispatchEvent(new CustomEvent("world-rotate", { detail: 0.6 }))} size="icon" type="button" variant="outline"><RotateCcw aria-hidden="true" /></Button>
            <Button aria-label="Putar kamera ke kanan" onClick={(event) => event.currentTarget.closest("[data-world]")?.querySelector("canvas")?.parentElement?.dispatchEvent(new CustomEvent("world-rotate", { detail: -0.6 }))} size="icon" type="button" variant="outline"><RotateCw aria-hidden="true" /></Button>
          </div>
          {panel && !screen && (
            <div aria-label={panel.label} className={`world-room absolute inset-x-2 ${wide ? "bottom-16" : "bottom-3"} z-10 mx-auto flex w-fit max-w-[95%] flex-wrap items-center justify-center gap-2 rounded-full border-2 border-white/70 bg-navy/90 px-4 py-2 text-sm text-white shadow-xl`} role="region">
              <strong>{panel.label}</strong>
              <span className="text-white/80">{panel.key === "learn" ? "Klik sebuah buku untuk membacanya" : panel.key === "game" ? (starting ? "Bubi menyusun soal dari materimu…" : "Geser layar, lalu klik untuk main") : panel.hint}</span>
              {panel.key === "game" && <><Button aria-label="Game sebelumnya" onClick={() => handle.current?.swipe(-1)} size="icon-sm" type="button" variant="secondary">‹</Button><Button aria-label="Game berikutnya" onClick={() => handle.current?.swipe(1)} size="icon-sm" type="button" variant="secondary">›</Button><Button disabled={starting} onClick={() => void startGame()} size="sm" type="button" variant="secondary">Pilihan Bubi</Button></>}
              {panel.key !== "game" && <Button onClick={() => setScreen({ href: stationHref(notebookId, panel), title: panel.label })} size="sm" type="button" variant="secondary">{panel.key === "learn" ? "Unggah materi" : "Buka layar"}</Button>}
              <Button aria-label="Kembali ke ruangan" onClick={leave} size="icon" type="button" variant="ghost"><X aria-hidden="true" /></Button>
              {gameError && <span className="w-full text-center text-warning" role="alert">{gameError}</span>}
            </div>
          )}
          {panel?.key === "learn" && picked && pickedTitle && <BookReader notebookId={notebookId} onClose={() => setPicked("")} sourceId={picked} title={pickedTitle} />}
          {screen && <RoomScreen fromMonitor={screen.title === "Arena game"} href={screen.href} onClose={() => { setScreen(null); handle.current?.surface(); }} title={screen.title} />}
        </div>
      )}
      <div aria-live="polite" className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3">
        <p className="text-sm">{near ? <><strong className="text-navy">{near.label}.</strong> {near.hint}</> : "Dekati salah satu sudut ruangan."}</p>
        <div className="flex gap-2">
          {near && <Button onClick={() => open(near)} size="sm" type="button">Buka {near.label.toLowerCase()}</Button>}
          <Button aria-pressed={follow} onClick={() => setFollow((value) => !value)} size="sm" type="button" variant="outline"><Footprints aria-hidden="true" />{follow ? "Bubi mengikuti" : "Bubi berkeliling"}</Button>
        </div>
      </div>
      <nav aria-label="Sudut ruangan" className="flex flex-wrap gap-2">
        {STATIONS.map((station) => (
          <Button key={station.key} onClick={() => open(station)} size="sm" type="button" variant="outline">{station.label}</Button>
        ))}
      </nav>
      <p className="text-xs leading-5 text-muted-foreground">Avatar menampilkan anggota yang sedang berada di Ruang 3D. Nama di atas avatar membantu kamu mengenali tiap pemain.</p>
    </div>
  );
}
