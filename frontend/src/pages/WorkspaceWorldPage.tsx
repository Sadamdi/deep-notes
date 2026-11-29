import { lazy, Suspense, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { Footprints } from "lucide-react";
import type { NotebookMember } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { WorkspaceTabs } from "@/components/shared/WorkspaceTabs";
import { useAuthMe } from "@/features/auth/useAuth";
import { useNotebook } from "@/features/notebooks/queries";
import type { WorldHandle } from "@/features/world/WorldScene";
import { stationHref, STATIONS, type Station } from "@/features/world/worldLayout";
import { api } from "@/lib/api";
import { RoomPanel, type RoomKind } from "@/features/world/RoomPanel";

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
  const [room, setRoom] = useState<RoomKind | null>(null);

  if (notebook.isPending || members.isPending) return <LoadingState label="Menyiapkan ruang 3D…" />;
  if (notebook.isError) return <ErrorState message={notebook.error.message} onRetry={() => void notebook.refetch()} />;
  if (members.isError) return <ErrorState message={members.error.message} onRetry={() => void members.refetch()} />;

  const go = (station: Station) => navigate(stationHref(notebookId, station));
  const isRoom = (station: Station): station is Station & { key: RoomKind } => station.key === "game" || station.key === "companion";
  // rooms are entered through their door; the other corners open their page directly
  const open = (station: Station) => {
    if (!isRoom(station)) return go(station);
    if (failed || !handle.current) return setRoom(station.key);
    handle.current.enter(station);
  };
  const leave = () => { setRoom(null); handle.current?.leave(); };
  const friends = members.data.filter((member) => member.id !== auth.data?.id).map((member) => member.name);

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={notebook.data.title} title="Ruang 3D" description="WASD atau panah untuk jalan, spasi untuk lompat, seret untuk memutar kamera, klik Bubi untuk ngobrol, E untuk masuk." />
      <WorkspaceTabs notebookId={notebookId} />
      {failed ? (
        <p className="rounded-2xl bg-muted p-4 text-sm">Perangkat ini tidak bisa menampilkan 3D. Pakai tombol di bawah untuk membuka tiap bagian.</p>
      ) : (
        <Suspense fallback={<LoadingState label="Membangun ruangan…" />}>
          <WorldScene follow={follow} onEntered={(station) => { if (isRoom(station)) setRoom(station.key); }} friends={friends} handle={handle} onFail={() => setFailed(true)} onNear={setNear} onOpen={open} />
        </Suspense>
      )}
      {room && <RoomPanel key={room} kind={room} notebookId={notebookId} onLeave={leave} />}
      <div aria-live="polite" className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3">
        <p className="text-sm">{near ? <><strong className="text-navy">{near.label}.</strong> {near.hint}</> : "Dekati salah satu sudut ruangan."}</p>
        <div className="flex gap-2">
          {near && <Button onClick={() => open(near)} size="sm" type="button">Buka {near.label.toLowerCase()}</Button>}
          <Button aria-pressed={follow} onClick={() => setFollow((value) => !value)} size="sm" type="button" variant="outline"><Footprints aria-hidden="true" />{follow ? "Bubi mengikuti" : "Bubi berkeliling"}</Button>
        </div>
      </div>
      <nav aria-label="Sudut ruangan" className="flex flex-wrap gap-2">
        {STATIONS.map((station) => (
          <Button key={station.key} onClick={() => (failed || !handle.current || isRoom(station) ? open(station) : handle.current.walkTo(station))} size="sm" type="button" variant="outline">{station.label}</Button>
        ))}
      </nav>
      <p className="text-xs leading-5 text-muted-foreground">Karakter anggota lain hanya menunjukkan siapa anggota workspace ini, bukan kehadiran langsung. Gerak Bubi di ruangan diatur aplikasi, bukan keputusan AI.</p>
    </div>
  );
}
