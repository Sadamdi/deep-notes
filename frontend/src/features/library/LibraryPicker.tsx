import { useMemo, useState } from "react";
import { Library } from "lucide-react";
import { AppDialog } from "@/components/shared/AppDialog";
import { ErrorState, LoadingState } from "@/components/shared/PageStates";
import { Button } from "@/components/ui/button";
import { useSources } from "@/features/notebooks/queries";
import { FieldIcon, LibraryItemCard, LibrarySearch, filterFields } from "./LibraryShelves";
import { useImportLibraryItems, useLibrary } from "./queries";

/** "Rak materi" inside a workspace: add ready-made, openly licensed materials as sources without uploading files. */
export function LibraryPicker({ notebookId, disabled, onAdded }: { notebookId: string; disabled: boolean; onAdded: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [fieldId, setFieldId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const library = useLibrary();
  const sources = useSources(notebookId);
  const importItems = useImportLibraryItems(notebookId);
  const fields = useMemo(() => filterFields(library.data?.fields ?? [], query, fieldId), [library.data, query, fieldId]);
  const owned = new Set((sources.data ?? []).map((source) => source.origin).filter(Boolean));
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 10 ? current : [...current, id]);

  return <AppDialog
    contentClassName="max-w-5xl"
    description="Materi siap pakai berlisensi terbuka. Pilih sampai 10 materi; Bubi langsung bisa menjawab dari materi itu."
    onOpenChange={(value) => { setOpen(value); if (!value) setSelected([]); }}
    open={open}
    title="Ambil dari rak materi"
    trigger={<Button disabled={disabled} onClick={() => setOpen(true)} variant="outline"><Library aria-hidden="true" />Rak materi</Button>}
  >
    {library.isPending ? <LoadingState label="Membuka rak materi…"/> : library.isError ? <ErrorState message={library.error.message} onRetry={() => void library.refetch()}/> : <div className="space-y-4">
      <LibrarySearch fieldId={fieldId} fields={library.data.fields} onField={setFieldId} onQuery={setQuery} query={query}/>
      <div className="max-h-[55vh] space-y-5 overflow-y-auto pr-1">
        {fields.length === 0 ? <p className="text-sm text-muted-foreground">Materi tidak ditemukan. Coba kata lain.</p> : fields.map((field) => <section className="space-y-2" key={field.id}>
          <h3 className="flex items-center gap-2 text-sm font-bold text-navy"><FieldIcon className="size-4 text-teal" icon={field.icon}/>{field.name}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field.items.map((item) => <LibraryItemCard item={item} key={item.id} onToggle={() => toggle(item.id)} owned={owned.has(item.sourceUrl)} selected={selected.includes(item.id)}/>)}
          </div>
        </section>)}
      </div>
      {importItems.isError && <ErrorState message={importItems.error.message}/>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="text-sm text-muted-foreground">{selected.length} materi dipilih{selected.length >= 10 ? " (maksimal 10)" : ""}</p>
        <Button disabled={selected.length === 0 || importItems.isPending} onClick={() => importItems.mutate(selected, {
          onSuccess: (result) => {
            setOpen(false);
            setSelected([]);
            const ready = result.added.filter((item) => item.status === "ready").length;
            onAdded(`${result.added.length} materi dari rak ditambahkan${ready ? `, ${ready} langsung siap` : ""}${result.skipped.length ? `; ${result.skipped.length} sudah ada` : ""}.`);
          },
        })}>{importItems.isPending ? "Menambahkan…" : `Tambahkan ${selected.length || ""} materi`.replace("  ", " ")}</Button>
      </div>
    </div>}
  </AppDialog>;
}
