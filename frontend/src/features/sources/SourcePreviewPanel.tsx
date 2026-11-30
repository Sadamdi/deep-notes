import { useQuery } from "@tanstack/react-query";
import type { SourceResponse } from "@deep-notes/shared";
import { useState } from "react";
import { LoadingState } from "@/components/shared/PageStates";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function SourcePreviewPanel({ notebookId, source }: { notebookId: string; source: SourceResponse | undefined }) {
  const sourceId = source?.id;
  const [selection, setSelection] = useState<{ id: string; page: number }>();
  const page = sourceId === selection?.id ? selection?.page ?? 1 : 1;
  const canPreviewPage = Boolean(source?.pageCount);
  const firstPage = useQuery({
    queryKey: ["notebooks", notebookId, "sources", sourceId, canPreviewPage ? page : "text"],
    queryFn: () => api<{ text: string }>(`/notebooks/${notebookId}/sources/${sourceId}/${canPreviewPage ? `pages/${page}` : "text"}`),
    enabled: Boolean(sourceId && source?.status === "ready"),
  });

  if (!source) {
    return <div className="flex h-full min-h-56 flex-col justify-between rounded-2xl bg-card p-5"><div><h2 className="font-bold text-navy">Pratinjau sumber</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Pilih satu materi untuk melihat status dan teks yang berhasil dibaca.</p></div><div className="mt-8 rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">Bubi hanya menjawab dari sumber yang siap.</div></div>;
  }

  return (
    <section className="flex h-full min-h-56 flex-col rounded-2xl bg-card p-5" aria-labelledby="source-preview-title">
      <h2 className="font-bold text-navy" id="source-preview-title">Pratinjau sumber</h2>
      <p className="mt-3 font-semibold">{source.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">Ditambahkan oleh {source.uploadedByName}{source.pageCount ? ` · ${source.pageCount} halaman` : ""}</p>
      <div className="mt-4 flex-1 rounded-xl bg-muted/60 p-4">
        {source.status === "processing" && <p className="text-sm leading-6 text-muted-foreground">Materi sedang dibaca. Pratinjau akan muncul setelah statusnya siap.</p>}
        {source.status === "failed" && <p className="text-sm leading-6 text-destructive">Materi belum bisa dipakai. {source.error}</p>}
        {source.status === "ready" && firstPage.isPending && <LoadingState label="Membuka materi…" />}
        {source.status === "ready" && firstPage.data && <><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{canPreviewPage ? `Halaman ${page}` : "Teks materi"}</p><p className="max-h-72 overflow-y-auto whitespace-pre-wrap text-sm leading-6">{firstPage.data.text}</p></>}
        {source.status === "ready" && canPreviewPage && (source.pageCount ?? 0) > 1 && <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={page <= 1} onClick={() => setSelection({ id: source.id, page: page - 1 })} size="sm" variant="outline">Sebelumnya</Button>
          <Button disabled={page >= (source.pageCount ?? 0)} onClick={() => setSelection({ id: source.id, page: page + 1 })} size="sm" variant="outline">Berikutnya</Button>
        </div>}
        {firstPage.isError && <p className="text-sm leading-6 text-muted-foreground">Pratinjau halaman belum tersedia. Sumber tetap dapat dipakai jika statusnya siap.</p>}
      </div>
    </section>
  );
}
