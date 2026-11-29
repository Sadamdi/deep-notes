import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { Footprints, Maximize2, Minimize2 } from "lucide-react";
import type { NotebookMember } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { WorkspaceTabs } from "@/components/shared/WorkspaceTabs";
import { useAuthMe } from "@/features/auth/useAuth";
import { useNotebook } from "@/features/notebooks/queries";
import type { WorldHandle } from "@/features/world/WorldScene";
import { stationHref, STATIONS, type Station } from "@/features/world/worldLayout";
import { api } from "@/lib/api";
import { StationPanel } from "@/features/world/StationPanel";

const WorldScene = lazy(() => import("@/features/world/WorldScene"));

export function WorkspaceWorldPage() {
  const { notebookId = "" } = useParams();
  const navigate = useNavigate();
  const notebook = useNotebook(notebookId);
  const auth = useAuthMe();
  const members = useQuery({ queryKey: ["notebooks", notebookId, "members"], queryFn: () => api<NotebookMember[]>(`/notebooks/${notebookId}/members`), enabled: Boolean(notebookId) });
  const [near, setNear] = useState<Station | null>(null);
  const [follow, setFollow] = useState(true);
  const [failed, setFailed] = useState(false);
  const handle = useRef<WorldHandle | null>(null);
  const [panel, setPanel] = useState<Station | null>(null);
  const [wide, setWide] = useState(false);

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

  if (notebook.isPending || members.isPending) return <LoadingState label="Menyiapkan ruang 3D…" />;
  if (notebook.isError) return <ErrorState message={notebook.error.message} onRetry={() => void notebook.refetch()} />;
  if (members.isError) return <ErrorState message={members.error.message} onRetry={() => void members.refetch()} />;

  const go = (station: Station) => navigate(stationHref(notebookId, station));
  const hasDoor = (station: Station) => station.key === "game" || station.key === "companion";
  // every corner first brings the camera over; rooms with a door are walked into
  const open = (station: Station) => {
    if (failed || !handle.current) return go(station);
    setPanel(null);
    handle.current.leave();
    if (hasDoor(station)) {
      handle.current.enter(station);
      return;
    }
    handle.current.focus(station);
    setPanel(station);
  };
  const entered = (station: Station) => { handle.current?.focus(station); setPanel(station); };
  const leave = () => { setPanel(null); handle.current?.leave(); };
  const friends = members.data.filter((member) => member.id !== auth.data?.id).map((member) => member.name);

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={notebook.data.title} title="Ruang 3D" description="WASD atau panah untuk jalan, spasi untuk lompat, seret untuk memutar kamera, klik Bubi untuk ngobrol, E untuk masuk." />
      <WorkspaceTabs notebookId={notebookId} />
      {failed ? (
        <p className="rounded-2xl bg-muted p-4 text-sm">Perangkat ini tidak bisa menampilkan 3D. Pakai tombol di bawah untuk membuka tiap bagian.</p>
      ) : (
        <div className={wide ? "fixed inset-0 z-50 bg-secondary" : "relative h-[68vh] min-h-96 overflow-hidden rounded-3xl border"}>
          <Suspense fallback={<LoadingState label="Membangun ruangan…" />}>
            <WorldScene follow={follow} friends={friends} handle={handle} onEntered={entered} onFail={() => setFailed(true)} onNear={setNear} onOpen={open} />
          </Suspense>
          <Button className="absolute left-3 top-3 z-10" onClick={toggleWide} size="sm" type="button" variant="outline">{wide ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}{wide ? "Kecilkan" : "Layar penuh"}</Button>
          {wide && (
            <nav aria-label="Pergi ke" className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap justify-center gap-2">
              {STATIONS.map((station) => <Button key={station.key} onClick={() => open(station)} size="sm" type="button" variant="outline">{station.label}</Button>)}
            </nav>
          )}
          {panel && <StationPanel key={panel.key} notebookId={notebookId} onClose={leave} role={notebook.data.role} station={panel} />}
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
      <p className="text-xs leading-5 text-muted-foreground">Karakter anggota lain hanya menunjukkan siapa anggota workspace ini, bukan kehadiran langsung. Gerak Bubi di ruangan diatur aplikasi, bukan keputusan AI.</p>
    </div>
  );
}
