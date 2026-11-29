// What you find after walking through a door: Bubi as host, and the activity choices of that room.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { DoorOpen } from "lucide-react";
import type { CreateSessionInput, ExplainRequest, ExplainPerformanceResponse, KnowledgeGaps, GameSession } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BubiMascot } from "@/components/shared/BubiMascot";
import { BubiLoading } from "@/components/shared/PageStates";
import { SourcePageDialog } from "@/features/sources/SourcePageDialog";
import { api } from "@/lib/api";
import { suggestStudy } from "./recommend";
import { WarmUp } from "./WarmUp";

export type RoomKind = "game" | "companion";

type GameType = NonNullable<CreateSessionInput["gameTypes"]>[number];
const games: { key: GameType; label: string }[] = [
  { key: "mcq", label: "Pilihan ganda" }, { key: "tf", label: "Benar atau salah" }, { key: "fill", label: "Isi yang hilang" },
  { key: "order", label: "Urutkan langkah" }, { key: "match", label: "Pasangkan istilah" }, { key: "guess_page", label: "Tebak halaman" }, { key: "teach", label: "Ajari Bubi" },
];
const roles: { key: ExplainRequest["style"]; label: string }[] = [{ key: "teacher", label: "Guru" }, { key: "friend", label: "Teman" }, { key: "coach", label: "Pelatih" }];

export function RoomPanel({ notebookId, kind, onLeave }: { notebookId: string; kind: RoomKind; onLeave: () => void }) {
  const gaps = useQuery({ queryKey: ["notebooks", notebookId, "gaps"], queryFn: () => api<KnowledgeGaps>(`/notebooks/${notebookId}/gaps`) });
  const suggestion = suggestStudy(gaps.data?.gaps ?? []);
  return (
    <section aria-label={kind === "game" ? "Ruang game" : "Ruang belajar Bubi"} className="world-room space-y-4 rounded-3xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-navy">{kind === "game" ? "Ruang game" : "Ruang belajar Bubi"}</h2>
        <Button onClick={onLeave} size="sm" type="button" variant="outline"><DoorOpen aria-hidden="true" />Keluar ruangan</Button>
      </div>
      {kind === "game" ? <GameRoom notebookId={notebookId} suggestion={suggestion} /> : <LessonRoom notebookId={notebookId} suggestion={suggestion} />}
    </section>
  );
}

type RoomProps = { notebookId: string; suggestion: ReturnType<typeof suggestStudy> };

function GameRoom({ notebookId, suggestion }: RoomProps) {
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: (input: Partial<CreateSessionInput>) => api<GameSession>(`/notebooks/${notebookId}/sessions`, { method: "POST", body: JSON.stringify({ mode: "solo", rounds: 3, ...input }) }),
    onSuccess: (session) => navigate(`/game/${notebookId}/sessions/${session.id}`),
  });
  return (
    <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
      <BubiMascot animation={create.isPending ? "think" : "wave"} className="mx-auto h-48" decorative emotion="antusias" three />
      <div className="space-y-3">
        <p className="rounded-2xl bg-secondary p-3 text-sm leading-6 text-navy">{create.isPending ? "Sebentar, aku susun soalnya dari materimu…" : `Aku temanmu di arena. ${suggestion.reason}`}</p>
        <Button disabled={create.isPending} onClick={() => create.mutate({ ...(suggestion.topic ? { focusTopic: suggestion.topic } : {}), ...(suggestion.gameTypes ? { gameTypes: suggestion.gameTypes } : {}) })} type="button">
          {create.isPending ? <BubiLoading label="Bubi sedang menyiapkan sesi…" variant="compact" /> : "Main sesuai saran Bubi"}
        </Button>
        <WarmUp notebookId={notebookId} topic={suggestion.topic} />
        <p className="text-sm font-semibold text-navy">Atau pilih sendiri</p>
        <div className="flex flex-wrap gap-2">{games.map((game) => <Button disabled={create.isPending} key={game.key} onClick={() => create.mutate({ gameTypes: [game.key] })} size="sm" type="button" variant="outline">{game.label}</Button>)}</div>
        {create.isError && <p className="text-sm text-destructive" role="alert">{create.error.message}</p>}
      </div>
    </div>
  );
}

function LessonRoom({ notebookId, suggestion }: RoomProps) {
  const [style, setStyle] = useState<ExplainRequest["style"]>("teacher");
  const [question, setQuestion] = useState("");
  const [beat, setBeat] = useState(0);
  const explain = useMutation({
    mutationFn: (body: { question: string; style: ExplainRequest["style"] }) => api<ExplainPerformanceResponse>(`/notebooks/${notebookId}/companion/explain`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => setBeat(0),
  });
  const lesson = explain.data?.performance;
  const current = lesson?.beats[beat];
  const citation = current && current.citation !== null ? lesson?.citations[current.citation] : undefined;
  const asked = question.trim() || suggestion.question;
  return (
    <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
      <BubiMascot animation={explain.isPending ? "think" : current?.animation ?? "write_on_board"} animationKey={`${lesson?.id}:${beat}`} className="mx-auto h-48" decorative emotion={current?.emotion ?? "senang"} speaking={Boolean(current)} three />
      <div className="space-y-3">
        <div aria-live="polite" className="min-h-24 rounded-2xl bg-secondary p-3 text-sm leading-6 text-navy">
          {explain.isPending ? "Aku baca materimu dulu…" : current ? current.say : `Aku siap jadi gurumu atau temanmu. ${suggestion.reason}`}
        </div>
        {lesson && (
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={beat === 0} onClick={() => setBeat(beat - 1)} size="sm" type="button" variant="outline">Sebelumnya</Button>
            <span className="text-xs text-muted-foreground">Langkah {beat + 1} dari {lesson.beats.length}</span>
            <Button disabled={beat >= lesson.beats.length - 1} onClick={() => setBeat(beat + 1)} size="sm" type="button">Lanjut</Button>
            {citation && citation.page !== null && <SourcePageDialog notebookId={notebookId} page={citation.page} sourceId={citation.sourceId} sourceTitle={citation.sourceTitle} />}
          </div>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Peran Bubi">{roles.map((role) => <Button aria-pressed={style === role.key} key={role.key} onClick={() => setStyle(role.key)} size="sm" type="button" variant={style === role.key ? "default" : "outline"}>{role.label}</Button>)}</div>
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); if (asked.length >= 3) explain.mutate({ question: asked, style }); }}>
          <label className="sr-only" htmlFor="room-question">Apa yang ingin kamu pelajari?</label>
          <Input id="room-question" maxLength={1000} onChange={(event) => setQuestion(event.target.value)} placeholder={suggestion.question} value={question} />
          <Button disabled={explain.isPending} type="submit">Ajari aku</Button>
        </form>
        {explain.isError && <p className="text-sm text-destructive" role="alert">{explain.error.message}</p>}
      </div>
    </div>
  );
}
