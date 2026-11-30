import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EditRequestState, NotebookResponse } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { api, jsonBody } from "@/lib/api";

type AccessMode = "private" | "public" | "public-edit";
const accessOptions = [
  { value: "private", title: "Privat", description: "Hanya anggota yang diundang." },
  { value: "public", title: "Publik · Viewer only", description: "Semua akun bisa membaca. Pemilik menyetujui permintaan edit." },
  { value: "public-edit", title: "Publik · Bisa edit", description: "Semua akun yang masuk bisa menambah atau mengubah materi sesuai izin editor." },
] as const;

export function accessMode(notebook: { visibility?: string; publicEdit?: boolean }): AccessMode {
  return notebook.visibility !== "public" ? "private" : notebook.publicEdit ? "public-edit" : "public";
}

export function accessLabel(notebook: { visibility?: string; publicEdit?: boolean }) {
  return accessOptions.find((option) => option.value === accessMode(notebook))!.title;
}

export function accessPayload(value: AccessMode) {
  return { visibility: value === "private" ? "private" as const : "public" as const, publicEdit: value === "public-edit" };
}

export function WorkspaceAccessChoices({ value, onChange }: { value: AccessMode; onChange: (value: AccessMode) => void }) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-semibold">Akses workspace</legend>
    <div className="grid gap-3 sm:grid-cols-3">
      {accessOptions.map((option) => <label className="cursor-pointer rounded-2xl border bg-muted/40 p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary/60" key={option.value}>
        <span className="flex items-center gap-2 text-sm font-semibold">
          <input checked={value === option.value} className="accent-primary" name="workspace-access" onChange={() => onChange(option.value)} type="radio" value={option.value}/>
          {option.title}
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">{option.description}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function WorkspaceAccessSettings({ notebook }: { notebook: NotebookResponse }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<AccessMode | null>(null);
  const savedMode = accessMode(notebook);
  const selected = draft ?? savedMode;
  const save = useMutation({
    mutationFn: () => api<NotebookResponse>(`/notebooks/${notebook.id}`, jsonBody("PATCH", accessPayload(selected))),
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ["notebooks"] }), client.invalidateQueries({ queryKey: ["public-notebooks"] })]);
      setDraft(null);
    },
  });
  return <details className="rounded-2xl border bg-card p-4">
    <summary className="cursor-pointer font-semibold text-navy">Pengaturan akses</summary>
    <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <WorkspaceAccessChoices onChange={setDraft} value={selected}/>
      {save.isError && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      {save.isSuccess && draft === null && <p role="status" className="text-sm">Pengaturan akses tersimpan.</p>}
      <Button disabled={selected === savedMode || save.isPending} type="submit">{save.isPending ? "Menyimpan…" : "Simpan akses"}</Button>
    </form>
  </details>;
}

export function RequestWorkspaceEdit({ notebookId }: { notebookId: string }) {
  const client = useQueryClient();
  const key = ["notebooks", notebookId, "edit-request"];
  const path = `/notebooks/${notebookId}/edit-request`;
  const request = useQuery({ queryKey: key, queryFn: () => api<EditRequestState>(path), refetchInterval: 15_000 });
  const submit = useMutation({
    mutationFn: () => api<EditRequestState>(path, jsonBody("POST", {})),
    onSuccess: (state) => client.setQueryData(key, state),
  });
  const state = request.data;
  const approved = state?.status === "approved" && !state.canRequest;
  useEffect(() => {
    if (approved) void client.invalidateQueries({ queryKey: ["notebooks", notebookId], exact: true });
  }, [approved, client, notebookId]);
  return <div className="flex flex-wrap items-center gap-3 text-sm" aria-live="polite">
    {state?.status === "pending" && <p>Permintaan edit menunggu persetujuan pemilik.</p>}
    {approved && <p>Akses edit disetujui.</p>}
    {state?.status === "rejected" && <p>Permintaan ditolak.{state.retryAt && ` Bisa diajukan lagi setelah ${new Date(state.retryAt).toLocaleString("id-ID")}.`}</p>}
    {state?.status === "closed" && <p>Permintaan ditutup karena pengaturan akses berubah.</p>}
    {state?.canRequest && <Button disabled={submit.isPending} onClick={() => submit.mutate()} variant="outline">{submit.isPending ? "Mengirim…" : "Minta akses edit"}</Button>}
    {request.isError && <Button onClick={() => void request.refetch()} variant="outline">Muat ulang status permintaan</Button>}
    {submit.isError && <p className="text-destructive" role="alert">{submit.error.message}</p>}
  </div>;
}
