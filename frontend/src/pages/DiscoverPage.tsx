import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { ArrowRight, Compass, FileText, Plus, Search, Users } from "lucide-react";
import type { PublicNotebook, PublicNotebookPage } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/PageStates";
import { api } from "@/lib/api";
import { accessLabel } from "@/features/notebooks/WorkspaceAccess";
import { WorkspaceCover } from "@/features/notebooks/WorkspaceCover";

function PublicNotebookCard({ notebook }: { notebook: PublicNotebook }) {
  return (
    <article className="discover-workspace-card flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border bg-card shadow-sm">
      <WorkspaceCover category={notebook.category} />
      <div className="flex flex-1 flex-col p-5">
        <h2 className="line-clamp-2 min-h-14 text-lg font-bold leading-7 text-navy">{notebook.title}</h2>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">{notebook.course || "Mata kuliah belum diisi"}</p>
        <p className="mt-3 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-muted-foreground">{notebook.description || "Ruang belajar bersama."}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Users aria-hidden="true" className="size-3.5" />{notebook.memberCount} anggota</span><span className="inline-flex items-center gap-1.5"><FileText aria-hidden="true" className="size-3.5" />{notebook.sourceCount} sumber</span></div>
        <p className="my-3 text-xs font-semibold text-navy">{accessLabel(notebook)}</p>
        <Button asChild className="mt-auto w-full"><Link to={`/workspaces/${notebook.id}`}>Buka workspace<ArrowRight aria-hidden="true" /></Link></Button>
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
  const notebooks = useInfiniteQuery({
    queryKey: ["public-notebooks", deferredQuery, activeCategory],
    initialPageParam: "",
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ q: deferredQuery, page: "1" });
      if (activeCategory !== "Semua topik") params.set("category", activeCategory);
      if (pageParam) params.set("cursor", pageParam);
      const data = await api<PublicNotebookPage | PublicNotebook[]>(`/public/notebooks?${params}`);
      return Array.isArray(data) ? { items: data, nextCursor: null } : data;
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const items = notebooks.data?.pages.flatMap((page) => page.items) ?? [];
  const [knownCategories, setKnownCategories] = useState<string[]>([]);
  useEffect(() => {
    if (!notebooks.data) return;
    const found = notebooks.data.pages.flatMap((page) => page.items.map((item) => item.category ?? "").filter(Boolean));
    setKnownCategories((known) => [...new Set([...known, ...found])].sort((a, b) => a.localeCompare(b, "id")));
  }, [notebooks.data]);
  const categories = knownCategories;
  const filteredNotebooks = items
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
      {notebooks.hasNextPage && <Button disabled={notebooks.isFetchingNextPage} onClick={() => void notebooks.fetchNextPage()} variant="outline">
        {notebooks.isFetchingNextPage ? "Memuat…" : "Muat workspace lainnya"}
      </Button>}
    </div>
  );
}
