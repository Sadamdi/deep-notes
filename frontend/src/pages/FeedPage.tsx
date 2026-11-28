import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { BookOpenText, PenLine, Users } from "lucide-react";
import type { FeedResponse, SavedPostList } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { BubiLoading, EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { PostComposer } from "@/features/feed/PostComposer";
import { FeedPostCard } from "@/features/feed/FeedPostCard";
import { ApiRequestError, api, jsonBody } from "@/lib/api";
import { legacySavedPostIdsKey, readSavedPostIds } from "@/features/feed/savedPosts";
import { StreakCard } from "@/components/shared/StreakCard";
import { useNotebooks } from "@/features/notebooks/queries";

export function FeedPage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const notebooks = useNotebooks();
  const initialScope = location.pathname === "/following" ? "following" : location.pathname === "/saved" ? "saved" : "all";
  const [scope, setScope] = useState<"all" | "following" | "saved">(initialScope);
  const hasSessionToShare = new URLSearchParams(location.search).has("session");
  const [composerOpen, setComposerOpen] = useState(hasSessionToShare);
  useEffect(() => {
    setScope(location.pathname === "/following" ? "following" : location.pathname === "/saved" ? "saved" : "all");
    setComposerOpen(new URLSearchParams(location.search).has("session"));
  }, [location.pathname, location.search]);
  const savedIds = useQuery({ queryKey: legacySavedPostIdsKey, queryFn: readSavedPostIds });
  const feed = useInfiniteQuery({
    queryKey: ["feed", scope],
    initialPageParam: null as string | null,
    enabled: scope !== "saved",
    queryFn: ({ pageParam }) => api<FeedResponse>(`/feed?scope=${scope === "following" ? "following" : "all"}&limit=20${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ""}`),
    getNextPageParam: (page) => page.nextBefore ?? undefined,
  });
  const savedPosts = useQuery({
    queryKey: ["saved-posts"],
    enabled: scope === "saved",
    queryFn: () => api<SavedPostList>("/saved-posts"),
  });
  const legacyIdsToImport = (savedIds.data ?? []).filter((id) => !savedPosts.data?.posts.some((post) => post.id === id));
  const [migrationNotice, setMigrationNotice] = useState("");
  const importSaved = useMutation({
    mutationFn: async () => {
      let imported = 0;
      let unavailable = 0;
      for (const id of legacyIdsToImport) {
        try {
          await api<{ saved: boolean }>(`/posts/${id}/save`, jsonBody("POST"));
          imported++;
        } catch (error) {
          if (error instanceof ApiRequestError && error.status === 404) unavailable++;
          else throw error;
        }
      }
      return { imported, unavailable };
    },
    onSuccess: async ({ imported, unavailable }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["saved-posts"] }),
        queryClient.invalidateQueries({ queryKey: ["feed"] }),
      ]);
      setMigrationNotice(`${imported} bacaan diimpor ke akunmu${unavailable ? `; ${unavailable} unggahan lama sudah tidak tersedia` : ""}. Salinan browser tetap disimpan.`);
    },
  });
  const posts = feed.data?.pages.flatMap((page) => page.posts) ?? [];
  const firstNotebook = notebooks.data?.[0];

  return (
    <div className="home-feed-page space-y-6">
      <PageTitle description="Bagikan rangkuman dan temukan cara belajar teman sekelas." eyebrow="Beranda" title="Ilmu dari teman" action={<div className="flex flex-wrap gap-2"><Button asChild variant="secondary"><Link to="/friends"><Users aria-hidden="true"/>Belajar bersama</Link></Button><Button aria-controls="feed-post-composer" aria-expanded={composerOpen} onClick={() => setComposerOpen((open) => !open)}><PenLine aria-hidden="true" />{composerOpen ? "Tutup formulir" : "Tulis unggahan"}</Button></div>} />
      <div className="home-feed-layout grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="home-feed-column min-w-0 space-y-4">
          <div className="flex w-fit gap-1 rounded-2xl bg-muted p-1" role="group" aria-label="Cakupan feed">
            <Button aria-pressed={scope === "all"} onClick={() => setScope("all")} size="sm" variant={scope === "all" ? "default" : "ghost"}>Semua</Button>
            <Button aria-pressed={scope === "following"} onClick={() => setScope("following")} size="sm" variant={scope === "following" ? "default" : "ghost"}>Mengikuti</Button>
            <Button aria-pressed={scope === "saved"} onClick={() => setScope("saved")} size="sm" variant={scope === "saved" ? "default" : "ghost"}>Tersimpan</Button>
          </div>
          {composerOpen && <div id="feed-post-composer"><PostComposer onClose={() => setComposerOpen(false)} /></div>}
          {scope === "saved" && legacyIdsToImport.length > 0 && <div className="space-y-2 rounded-2xl border border-warning/50 bg-warning/15 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm leading-6"><strong className="text-navy">Ada {legacyIdsToImport.length} bacaan lama di browser ini.</strong> Impor agar tersimpan di akunmu.</p><Button disabled={importSaved.isPending} onClick={() => importSaved.mutate()} size="sm">{importSaved.isPending ? "Mengimpor…" : "Impor bacaan lama"}</Button></div>{migrationNotice && <p className="text-xs text-muted-foreground" role="status">{migrationNotice}</p>}{importSaved.isError && <p className="text-xs text-destructive" role="alert">{importSaved.error instanceof Error ? importSaved.error.message : "Bacaan lama belum berhasil diimpor. Coba lagi; item yang sudah masuk tidak akan digandakan."}</p>}</div>}
          {scope === "saved" ? savedPosts.isPending ? <LoadingState label="Memuat bacaan tersimpan…"/> : savedPosts.isError ? <ErrorState message={savedPosts.error instanceof ApiRequestError && savedPosts.error.status === 404 ? "Server belum menyediakan daftar bacaan tersimpan. Sambungkan ke backend terbaru; daftar lama di browser tetap aman." : savedPosts.error.message} onRetry={() => void savedPosts.refetch()}/> : savedPosts.data.posts.length === 0 ? <EmptyState description="Gunakan tombol Simpan pada unggahan untuk menyimpannya ke akunmu." title="Belum ada bacaan tersimpan"/> : <div className="space-y-4">{savedPosts.data.posts.map((post) => <FeedPostCard key={post.id} post={post}/>)}</div> : feed.isPending ? <LoadingState label="Memuat unggahan…" /> : feed.isError ? <ErrorState message={feed.error.message} onRetry={() => void feed.refetch()} /> : posts.length === 0 ? <EmptyState description={scope === "following" ? "Ikuti teman agar unggahan mereka muncul di sini." : "Belum ada unggahan. Bagikan satu hal yang baru kamu pelajari."} title="Feed masih kosong" /> : <div className="space-y-4">{posts.map((post) => <FeedPostCard key={post.id} post={post} />)}</div>}
          {scope !== "saved" && feed.hasNextPage && <Button aria-busy={feed.isFetchingNextPage} className="w-full" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()} variant="outline">{feed.isFetchingNextPage ? <BubiLoading label="Bubi sedang memuat unggahan…" variant="compact"/> : "Muat unggahan berikutnya"}</Button>}
        </div>
        <aside className="home-feed-sidebar min-w-0 space-y-4 xl:sticky xl:top-24">
          <div className="home-resume-card relative isolate overflow-hidden rounded-3xl bg-navy p-5 text-white" data-reveal-card>
            <img alt="" className="pointer-events-none absolute bottom-10 right-2 z-0 w-[34%] opacity-60" src="/assets/bubi-idle.svg" />
            <div className="relative z-10">
              <p className="text-xs font-semibold text-white/90">Lanjutkan belajar</p>
              <h2 className="mt-1 truncate pr-20 text-lg font-bold">{firstNotebook?.title ?? (notebooks.isError ? "Workspace belum termuat" : "Mulai ruang belajarmu")}</h2>
              <p className="mt-1 truncate pr-20 text-sm text-white/90">{firstNotebook?.course || (firstNotebook ? "Lanjutkan belajar bersama Bubi." : notebooks.isError ? "Coba muat ulang daftar workspace." : "Buat workspace untuk menyimpan materi.")}</p>
            {notebooks.isPending ? (
              <Button className="mt-6 w-full bg-white text-navy hover:bg-secondary" disabled>Memuat workspace…</Button>
            ) : notebooks.isError ? (
              <Button className="mt-6 w-full bg-white text-navy hover:bg-secondary" onClick={() => void notebooks.refetch()}>Coba lagi</Button>
            ) : (
              <Button asChild className="mt-6 w-full bg-white text-navy hover:bg-secondary">
                <Link to={firstNotebook ? `/workspaces/${firstNotebook.id}/companion` : "/workspaces/new"}>{firstNotebook ? "Lanjutkan dengan Bubi" : "Buat workspace"}</Link>
              </Button>
            )}
            </div>
          </div>
          <section className="home-workspaces-card rounded-3xl border p-5" aria-labelledby="my-workspaces-title" data-reveal-card><div className="flex items-center justify-between gap-2"><h2 className="font-bold text-navy" id="my-workspaces-title">Workspace saya</h2><Button asChild size="sm" variant="ghost"><Link to="/workspaces">Lihat semua</Link></Button></div>{notebooks.isPending ? <p className="mt-3 text-sm text-muted-foreground">Memuat workspace…</p> : notebooks.isError ? <div className="mt-3 space-y-2"><p className="text-sm text-muted-foreground">Workspace belum berhasil dimuat.</p><Button onClick={() => void notebooks.refetch()} size="sm" variant="outline">Coba lagi</Button></div> : notebooks.data.length === 0 ? <p className="mt-3 text-sm leading-6 text-muted-foreground">Workspace yang kamu buat atau ikuti akan muncul di sini.</p> : <ul className="mt-3 space-y-2">{notebooks.data.slice(0, 3).map((notebook) => <li key={notebook.id}><Link className="home-workspace-link flex items-center gap-3 rounded-2xl p-3 transition-colors" to={`/workspaces/${notebook.id}`}><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/80 text-primary"><BookOpenText aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-navy">{notebook.title}</span><span className="block truncate text-xs text-muted-foreground">{notebook.course || "Ruang belajar"}</span></span></Link></li>)}</ul>}</section>
          <StreakCard className="home-streak-card" />
        </aside>
      </div>
    </div>
  );
}
