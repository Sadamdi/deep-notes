import { ArrowRight, FileText, Library, Plus, Users } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { WorkspaceCover } from "@/features/notebooks/WorkspaceCover";
import { accessLabel } from "@/features/notebooks/WorkspaceAccess";
import { useNotebooks } from "@/features/notebooks/queries";

export function WorkspacesPage() {
  const notebooks = useNotebooks();
  return (
    <div className="space-y-6">
      <PageTitle action={<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/library"><Library aria-hidden="true" />Rak materi</Link></Button><Button asChild><Link to="/workspaces/new"><Plus aria-hidden="true" />Buat workspace</Link></Button></div>} description="Materi belajar kelompok yang hanya bisa diakses sesuai peranmu." eyebrow="Workspace Saya" title="Semua workspace" />
      {notebooks.isPending ? <LoadingState label="Memuat workspace…" /> : notebooks.isError ? <ErrorState message={notebooks.error.message} onRetry={() => void notebooks.refetch()} /> : notebooks.data.length === 0 ? (
        <EmptyState action={<div className="flex flex-wrap justify-center gap-2"><Button asChild><Link to="/workspaces/new"><Plus aria-hidden="true" />Buat workspace</Link></Button><Button asChild variant="outline"><Link to="/library"><Library aria-hidden="true" />Mulai dari rak materi</Link></Button></div>} description="Buat ruang belajar untuk satu mata kuliah, atau mulai dari rak materi tanpa perlu unggah file." title="Workspace belum dibuat" />
      ) : (
        <div className="grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-3">
          {notebooks.data.map((notebook) => (
            <Card className="workspace-list-card flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border-border/70 bg-card p-0" key={notebook.id}>
              <WorkspaceCover category={notebook.category} />
              <div className="flex flex-1 flex-col p-5">
                <h2 className="line-clamp-2 min-h-14 text-lg font-bold leading-7 text-navy">{notebook.title}</h2>
                <p className="mt-1 text-sm font-semibold text-muted-foreground">{notebook.course || "Mata kuliah belum diisi"}</p>
                <p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">{notebook.description || "Belajar bersama dari sumber kelompok."}</p>
                <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5"><Users aria-hidden="true" className="size-3.5" />{notebook.memberCount} anggota</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5"><FileText aria-hidden="true" className="size-3.5" />{notebook.sourceCount} sumber</span>
                  <span className="rounded-full bg-secondary px-3 py-1.5 font-semibold text-secondary-foreground">{notebook.role} · {accessLabel(notebook)}</span>
                </div>
                <Button asChild className="mt-auto w-full" variant="outline"><Link to={`/workspaces/${notebook.id}`}>Buka workspace<ArrowRight aria-hidden="true" /></Link></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
