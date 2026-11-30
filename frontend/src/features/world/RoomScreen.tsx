// A big screen floating in the 3D room that runs the real feature, so learning never leaves the room.
import { Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RoomScreen({ href, title, onClose, fromMonitor = false }: { href: string; title: string; onClose: () => void; fromMonitor?: boolean }) {
  return (
    <section aria-label={`Layar ${title}`} className={`${fromMonitor ? "world-screen--monitor" : "world-screen"} absolute inset-2 z-30 flex flex-col overflow-hidden rounded-3xl border-8 border-navy bg-card shadow-2xl sm:inset-x-[6%] sm:inset-y-[4%]`}>
      <div className="flex items-center justify-between gap-2 bg-navy px-3 py-1.5 text-white">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <Button onClick={onClose} size="sm" type="button" variant="secondary"><Minimize2 aria-hidden="true" />Kembali ke ruangan</Button>
      </div>
      <iframe className="size-full flex-1 border-0 bg-background" src={href} title={title} />
    </section>
  );
}
