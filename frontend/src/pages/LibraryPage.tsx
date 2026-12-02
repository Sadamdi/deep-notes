import { useMemo, useState } from "react";
import { ArrowLeft, Library, Plus, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { AppDialog } from "@/components/shared/AppDialog";
import { BubiLoading, EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/shared/PageStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldIcon, LibraryItemCard, LibrarySearch, filterFields } from "@/features/library/LibraryShelves";
import { useCreateLibraryWorkspace, useImportLibraryItems, useLibrary } from "@/features/library/queries";
import { useNotebooks } from "@/features/notebooks/queries";

export function LibraryPage() {
  const library = useLibrary();
  const notebooks = useNotebooks();
  const navigate = useNavigate();
  const create = useCreateLibraryWorkspace();
  const [query, setQuery] = useState("");
  const [fieldId, setFieldId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const importItems = useImportLibraryItems(target);
  const fields = useMemo(() => filterFields(library.data?.fields ?? [], query, fieldId), [library.data, query, fieldId]);

  if (library.isPending) return <LoadingState label="Bubi sedang merapikan rak materi…" />;
  if (library.isError) return <ErrorState message={library.error.message} onRetry={() => void library.refetch()} />;

  const editable = (notebooks.data ?? []).filter((notebook) => notebook.role !== "viewer");
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 10 ? current : [...current, id]);
  const open = (notebookId: string) => navigate(`/workspaces/${notebookId}`);
  const totalItems = library.data.fields.reduce((sum, field) => sum + field.items.length, 0);

  return <div className="space-y-6 pb-24">
    <PageTitle
      action={<Button asChild variant="outline"><Link to="/workspaces"><ArrowLeft aria-hidden="true"/>Workspace saya</Link></Button>}
      description={`${totalItems} materi dari ${library.data.fields.length} bidang, siap dipakai tanpa unggah file. Semuanya berlisensi terbuka dan mencantumkan sumber aslinya.`}
      eyebrow="Rak materi"
      title="Mulai belajar dari rak"
    />
    <div className="flex items-start gap-3 rounded-2xl bg-secondary/70 p-4 text-sm leading-6">
      <Library aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal"/>
      <p>Pilih satu bidang untuk langsung membuat workspace berisi tiga materinya, atau centang materi dari beberapa bidang. Materi ensiklopedia berbahasa Indonesia; jurnal berbahasa Inggris dan tetap bisa ditanyakan dalam bahasa Indonesia.</p>
    </div>
    <LibrarySearch fieldId={fieldId} fields={library.data.fields} onField={setFieldId} onQuery={setQuery} query={query}/>
    {create.isError && <ErrorState message={create.error.message}/>}
    {fields.length === 0 ? <EmptyState description="Coba kata lain atau pilih semua bidang." title="Materi tidak ditemukan"/> : fields.map((field) => <section aria-labelledby={`shelf-${field.id}`} className="space-y-3" key={field.id}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-navy text-white"><FieldIcon className="size-5" icon={field.icon}/></span>
          <div><h2 className="font-bold text-navy" id={`shelf-${field.id}`}>{field.name}</h2><p className="text-xs text-muted-foreground">{field.items.length} materi</p></div>
        </div>
        <Button disabled={create.isPending} onClick={() => create.mutate({ fieldId: field.id }, { onSuccess: (result) => open(result.notebookId) })} size="sm" variant="outline">
          {create.isPending && create.variables?.fieldId === field.id ? <BubiLoading label="Menyiapkan workspace…" variant="compact"/> : <><Plus aria-hidden="true"/>Buat workspace dari rak ini</>}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {field.items.map((item) => <LibraryItemCard item={item} key={item.id} onToggle={() => toggle(item.id)} selected={selected.includes(item.id)}/>)}
      </div>
    </section>)}

    {selected.length > 0 && <div className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3 shadow-lg lg:bottom-6" role="region" aria-label="Materi terpilih">
      <p className="text-sm font-semibold text-navy">{selected.length} materi dipilih{selected.length >= 10 ? " (maksimal 10)" : ""}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setSelected([])} size="sm" variant="ghost">Batal</Button>
        <AppDialog description="Materi terpilih masuk ke workspace yang kamu kelola sebagai sumber yang siap ditanya." onOpenChange={setAddOpen} open={addOpen} title="Tambahkan ke workspace" trigger={<Button disabled={editable.length === 0} size="sm" variant="outline">Tambahkan ke workspace</Button>}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); importItems.mutate(selected, { onSuccess: () => { setAddOpen(false); open(target); } }); }}>
            <div className="space-y-2"><Label htmlFor="library-target">Workspace</Label>
              <select className="h-11 w-full rounded-xl border bg-background px-3 text-sm" id="library-target" onChange={(event) => setTarget(event.target.value)} required value={target}>
                <option value="">Pilih workspace…</option>
                {editable.map((notebook) => <option key={notebook.id} value={notebook.id}>{notebook.title}</option>)}
              </select>
            </div>
            {importItems.isError && <ErrorState message={importItems.error.message}/>}
            <Button className="w-full" disabled={!target || importItems.isPending} type="submit">{importItems.isPending ? "Menambahkan…" : `Tambahkan ${selected.length} materi`}</Button>
          </form>
        </AppDialog>
        <AppDialog description="Workspace baru bersifat privat; kamu bisa mengundang teman setelahnya." onOpenChange={setNewOpen} open={newOpen} title="Workspace baru dari rak" trigger={<Button size="sm"><Sparkles aria-hidden="true"/>Buat workspace</Button>}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); create.mutate({ itemIds: selected, ...(title.trim().length >= 3 ? { title: title.trim() } : {}) }, { onSuccess: (result) => { setNewOpen(false); open(result.notebookId); } }); }}>
            <div className="space-y-2"><Label htmlFor="library-title">Judul workspace <span className="font-normal text-muted-foreground">(opsional)</span></Label><Input id="library-title" maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="Misalnya Persiapan UTS Farmakologi" value={title}/></div>
            {create.isError && <ErrorState message={create.error.message}/>}
            <Button className="w-full" disabled={create.isPending} type="submit">{create.isPending ? "Menyiapkan…" : `Buat dengan ${selected.length} materi`}</Button>
          </form>
        </AppDialog>
      </div>
    </div>}
  </div>;
}

