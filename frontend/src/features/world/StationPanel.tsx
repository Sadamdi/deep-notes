// The interface that appears inside the 3D room once the camera reaches a corner.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { X } from "lucide-react";
import type { CreateSessionInput, GameSession, KnowledgeGaps, NotebookRole } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { BubiLoading } from "@/components/shared/PageStates";
import { useSources } from "@/features/notebooks/queries";
import { SourceUploader } from "@/features/sources/SourceUploader";
import { api } from "@/lib/api";
import { RoomPanel } from "./RoomPanel";
import { suggestStudy } from "./recommend";
import { stationHref, type Station } from "./worldLayout";

type GameType = NonNullable<CreateSessionInput["gameTypes"]>[number];
const games: { key: GameType; label: string }[] = [
  { key: "mcq", label: "Pilihan ganda" }, { key: "tf", label: "Benar atau salah" }, { key: "fill", label: "Isi yang hilang" },
  { key: "order", label: "Urutkan langkah" }, { key: "match", label: "Pasangkan" }, { key: "guess_page", label: "Tebak halaman" }, { key: "teach", label: "Ajari Bubi" },
];

export function StationPanel({ notebookId, role, station, onClose }: { notebookId: string; role: NotebookRole; station: Station; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <aside aria-label={station.label} className="world-room absolute inset-x-2 bottom-2 top-auto z-10 max-h-[78%] overflow-y-auto rounded-3xl border bg-card/95 p-4 text-foreground shadow-xl backdrop-blur sm:inset-x-auto sm:right-3 sm:top-3 sm:max-h-none sm:w-96">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><h2 className="font-bold text-navy">{station.label}</h2><p className="text-xs leading-5 text-muted-foreground">{station.hint}</p></div>
        <Button aria-label="Tutup panel" onClick={onClose} size="icon" type="button" variant="ghost"><X aria-hidden="true" /></Button>
      </div>
      {station.key === "learn" && <Shelf notebookId={notebookId} role={role} />}
      {station.key === "game" && <Arena notebookId={notebookId} />}
      {station.key === "companion" && <RoomPanel kind="companion" notebookId={notebookId} onLeave={onClose} />}
      <Button className="mt-3 w-full" onClick={() => navigate(stationHref(notebookId, station))} size="sm" type="button" variant="outline">Buka halaman penuh</Button>
    </aside>
  );
}

function Shelf({ notebookId, role }: { notebookId: string; role: NotebookRole }) {
  const sources = useSources(notebookId);
  return (
    <div className="space-y-3">
      <SourceUploader canUpload={role !== "viewer"} notebookId={notebookId} />
      <ul className="max-h-56 space-y-2 overflow-y-auto">
        {(sources.data ?? []).map((source) => (
          <li className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 p-2 text-sm" key={source.id}>
            <span className="min-w-0 truncate">{source.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{source.status === "ready" ? "siap" : source.status === "failed" ? "gagal" : "diproses"}</span>
          </li>
        ))}
      </ul>
      {sources.data?.length === 0 && <p className="text-sm text-muted-foreground">Rak masih kosong.</p>}
    </div>
  );
}

function Arena({ notebookId }: { notebookId: string }) {
  const navigate = useNavigate();
  const sources = useSources(notebookId);
  const gaps = useQuery({ queryKey: ["notebooks", notebookId, "gaps"], queryFn: () => api<KnowledgeGaps>(`/notebooks/${notebookId}/gaps`) });
  const suggestion = suggestStudy(gaps.data?.gaps ?? []);
  const [sourceId, setSourceId] = useState("");
  const [type, setType] = useState<GameType | "">("");
  const [rounds, setRounds] = useState(3);
  const create = useMutation({
    mutationFn: () => api<GameSession>(`/notebooks/${notebookId}/sessions`, { method: "POST", body: JSON.stringify({ mode: "solo", rounds, ...(sourceId ? { sourceIds: [sourceId] } : {}), ...(type ? { gameTypes: [type] } : suggestion.gameTypes ? { gameTypes: suggestion.gameTypes } : {}), ...(!type && suggestion.topic ? { focusTopic: suggestion.topic } : {}) }) }),
    onSuccess: (session) => navigate(`/game/${notebookId}/sessions/${session.id}`),
  });
  const select = "h-10 w-full rounded-xl border bg-background px-3 text-sm";
  return (
    <div className="space-y-3 text-sm">
      <p className="rounded-2xl bg-secondary p-3 leading-6 text-navy">{suggestion.reason}</p>
      <label className="block font-semibold">1. Materi
        <select className={select} onChange={(event) => setSourceId(event.target.value)} value={sourceId}>
          <option value="">Semua materi siap</option>
          {(sources.data ?? []).filter((source) => source.status === "ready").map((source) => <option key={source.id} value={source.id}>{source.title}</option>)}
        </select>
      </label>
      <label className="block font-semibold">2. Permainan
        <select className={select} onChange={(event) => setType(event.target.value as GameType | "")} value={type}>
          <option value="">Pilihan Bubi</option>
          {games.map((game) => <option key={game.key} value={game.key}>{game.label}</option>)}
        </select>
      </label>
      <label className="block font-semibold">3. Jumlah ronde: {rounds}
        <input className="w-full accent-primary" max={10} min={3} onChange={(event) => setRounds(Number(event.target.value))} type="range" value={rounds} />
      </label>
      <Button className="w-full" disabled={create.isPending} onClick={() => create.mutate()} type="button">{create.isPending ? <BubiLoading label="Bubi sedang menyiapkan sesi…" variant="compact" /> : "Mulai main"}</Button>
      {create.isError && <p className="text-destructive" role="alert">{create.error.message}</p>}
    </div>
  );
}
