import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { ArrowRight, BookOpenText, Compass, Plus, Search, Users } from "lucide-react";
import type { PublicNotebook } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AppDialog } from "@/components/shared/AppDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/PageStates";
import { ApiRequestError, api, jsonBody } from "@/lib/api";

function PublicNotebookCard({ notebook }: { notebook: PublicNotebook }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const queryClient = useQueryClient();
  const join = useMutation({
    mutationFn: () => api<{ status: "pending" }>(`/public/notebooks/${notebook.id}/join-requests`, jsonBody("POST", { message })),
    onSuccess: async () => {
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["public-notebooks"] });
    },
  });

  const category = notebook.category || "Mata kuliah";
  const categoryTone = /matematika|statistika|kalkulus/i.test(category)
    ? "bg-warning text-warning-foreground"
    : /bisnis|ekonomi|manajemen/i.test(category)
      ? "bg-secondary text-secondary-foreground"
      : /informatika|komputer|teknologi|programming/i.test(category)
        ? "bg-game-purple text-navy"
        : "bg-secondary text-secondary-foreground";

  return (
    <article className="discover-workspace-card overflow-hidden rounded-3xl border bg-card shadow-sm">
      <div className={`flex min-h-14 items-center justify-between gap-3 px-4 ${categoryTone}`}><span className="inline-flex items-center gap-2 text-sm font-bold"><BookOpenText aria-hidden="true" className="size-4" />{category}</span><span className="text-xs font-semibold">Publik</span></div>
      <div className="p-5">
        <h2 className="line-clamp-2 min-h-14 text-lg font-bold text-navy">{notebook.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{notebook.course || "Mata kuliah belum diisi"}</p>
        <p className="mt-3 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-muted-foreground">{notebook.description || "Ruang belajar bersama."}</p>
        <div className="mt-4 flex gap-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><Users aria-hidden="true" className="size-3.5" />{notebook.memberCount} anggota</span><span className="inline-flex items-center gap-1"><BookOpenText aria-hidden="true" className="size-3.5" />{notebook.sourceCount} sumber</span></div>
        {notebook.isMember ? <Button asChild className="mt-5 w-full"><Link to={`/workspaces/${notebook.id}`}>Lihat workspace<ArrowRight aria-hidden="true" /></Link></Button> : join.isSuccess ? <Button className="mt-5 w-full" disabled variant="secondary">Permintaan terkirim</Button> : <AppDialog description="Pemilik workspace akan meninjau permintaanmu." onOpenChange={setOpen} open={open} title="Minta bergabung" trigger={<Button className="mt-5 w-full" onClick={() => setOpen(true)} variant="outline">Minta bergabung</Button>}>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); join.mutate(); }}>
          <label className="block space-y-2 text-sm font-semibold" htmlFor={`join-message-${notebook.id}`}>Pesan untuk pemilik <span className="font-normal text-muted-foreground">(opsional)</span></label>
          <Textarea className="min-h-24" id={`join-message-${notebook.id}`} maxLength={300} onChange={(event) => setMessage(event.target.value)} value={message} />
          {join.isError && <ErrorState message={join.error instanceof ApiRequestError ? join.error.message : "Permintaan belum berhasil dikirim."} />}
          <Button className="w-full" disabled={join.isPending} type="submit">{join.isPending ? "Mengirim…" : "Kirim permintaan"}</Button>
        </form>
        </AppDialog>}
      </div>
    </article>
  );
}

export function DiscoverPage() {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [activeCategory, setActiveCategory] = useState("Semua topik");
  const [sortMode, setSortMode] = useState<"recommended" | "newest" | "title">("recommended");
  const searchRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query.trim());
  const notebooks = useQuery({
    queryKey: ["public-notebooks", deferredQuery],
    queryFn: () => api<PublicNotebook[]>(`/public/notebooks?q=${encodeURIComponent(deferredQuery)}`),
  });
  const categories = [...new Set((notebooks.data ?? []).map((notebook) => notebook.category?.trim()).filter((category): category is string => Boolean(category)))].sort((a, b) => a.localeCompare(b, "id"));
  const filteredNotebooks = (notebooks.data ?? [])
    .filter((notebook) => activeCategory === "Semua topik" || notebook.category === activeCategory)
    .sort((a, b) => {
      if (sortMode === "title") return a.title.localeCompare(b.title, "id");
      if (sortMode === "newest") return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return 0;
    });

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== "/" || event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  return (
    <div className="space-y-6">
      <div className="discover-hero flex flex-col gap-5 rounded-3xl px-5 py-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-7">
        <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/90">Jelajah / Workspace</p><h1 className="mt-2 text-2xl font-bold leading-tight sm:text-3xl">Jelajah Workspace</h1><p className="mt-2 max-w-xl text-sm leading-6 text-white/95 sm:text-base">Temukan bahan kuliah, tukar catatan, dan pahami materi bareng teman.</p></div>
        <Button asChild className="discover-create-button shrink-0"><Link to="/workspaces/new"><Plus aria-hidden="true" />Buat workspace</Link></Button>
      </div>
      <section aria-label="Cari workspace" className="space-y-4">
        <div className="discover-search-row grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="relative block"><span className="sr-only">Cari workspace</span><Search aria-hidden="true" className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" /><Input className="discover-search-input bg-card pl-12 pr-12" onChange={(event) => { setQuery(event.target.value); setActiveCategory("Semua topik"); }} placeholder="Cari judul, mata kuliah, atau topik…" ref={searchRef} value={query} /><kbd aria-hidden="true" className="discover-search-shortcut">/</kbd></label>
          <label className="discover-sort-control"><span className="sr-only">Urutkan workspace</span><Compass aria-hidden="true" className="size-4 shrink-0" /><select aria-label="Urutkan workspace" onChange={(event) => setSortMode(event.target.value as typeof sortMode)} value={sortMode}><option value="recommended">Rekomendasi</option><option value="newest">Terbaru</option><option value="title">Judul A–Z</option></select></label>
        </div>
        <div aria-label="Filter topik" className="flex flex-wrap items-center gap-2" role="group">
          {["Semua topik", ...categories].map((category) => <Button aria-pressed={activeCategory === category} className="rounded-full" key={category} onClick={() => setActiveCategory(category)} size="sm" variant={activeCategory === category ? "default" : "ghost"}>{category}</Button>)}
        </div>
      </section>
      <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><p>Belajar lebih ringan saat dibagikan.</p>{!notebooks.isError && <p>{notebooks.isPending ? "Mencari workspace…" : `${filteredNotebooks.length} workspace`}</p>}</div>
      {notebooks.isPending ? <LoadingState label="Mencari workspace…" /> : notebooks.isError ? <ErrorState message={notebooks.error.message} onRetry={() => void notebooks.refetch()} /> : filteredNotebooks.length === 0 ? <EmptyState description={activeCategory === "Semua topik" ? "Coba kata kunci lain atau buat workspace publik untuk dibagikan." : `Belum ada workspace di topik ${activeCategory}. Pilih topik lain atau buat workspace publik.`} title={activeCategory === "Semua topik" ? "Belum ada hasil" : "Belum ada topik ini"} /> : <section aria-label="Workspace publik" className="discover-results grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filteredNotebooks.map((notebook) => <PublicNotebookCard key={notebook.id} notebook={notebook} />)}</section>}
    </div>
  );
}
