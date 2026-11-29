// An open book inside the room: reads the picked source page by page.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function BookReader({ notebookId, sourceId, title, onClose }: { notebookId: string; sourceId: string; title: string; onClose: () => void }) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [sourceId]);
  const content = useQuery({ queryKey: ["notebooks", notebookId, "sources", sourceId, "pages", page], queryFn: () => api<{ page: number; text: string }>(`/notebooks/${notebookId}/sources/${sourceId}/pages/${page}`), retry: false });

  return (
    <section aria-label={`Buku ${title}`} className="world-book absolute inset-x-2 bottom-2 z-20 flex max-h-[72%] flex-col rounded-3xl border-8 border-[#a97b46] bg-[#fffaf0] p-4 text-foreground shadow-2xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[min(34rem,55%)]">
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="font-bold leading-6 text-navy">{title}</h3>
        <Button aria-label="Tutup buku" onClick={onClose} size="icon" type="button" variant="ghost"><X aria-hidden="true" /></Button>
      </div>
      <div aria-live="polite" className="world-book-page min-h-24 flex-1 overflow-y-auto whitespace-pre-wrap text-sm leading-6" key={page}>
        {content.isPending ? "Membuka halaman…" : content.isError ? "Halaman ini tidak bisa dibuka." : content.data.text}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Button disabled={page === 1} onClick={() => setPage(page - 1)} size="sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" />Sebelumnya</Button>
        <span className="text-xs text-muted-foreground">Halaman {page}</span>
        <Button disabled={content.isError} onClick={() => setPage(page + 1)} size="sm" type="button" variant="outline">Berikutnya<ChevronRight aria-hidden="true" /></Button>
      </div>
    </section>
  );
}
