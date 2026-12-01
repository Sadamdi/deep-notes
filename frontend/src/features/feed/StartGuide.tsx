// "Start here" on the home page: the best-case path through Deep Notes, ticked off from real data where we have it.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Check, ChevronRight, X } from "lucide-react";
import type { NotebookListItem, UserStats } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

const HIDDEN_KEY = "deep-notes:start-guide-hidden";

export function StartGuide({ notebooks }: { notebooks: NotebookListItem[] }) {
  const [hidden, setHidden] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem(HIDDEN_KEY) === "1");
  const stats = useQuery({ queryKey: ["me", "stats"], queryFn: () => api<UserStats>("/me/stats") });
  if (hidden) return null;
  const first = notebooks[0];
  const withSources = notebooks.find((notebook) => notebook.sourceCount > 0) ?? first;
  const base = withSources ? `/workspaces/${withSources.id}` : "/workspaces/new";
  const steps = [
    { label: "Siapkan ruang kelompok", note: "Satu workspace per mata kuliah, undang temanmu.", href: "/workspaces/new", done: notebooks.length > 0 },
    { label: "Unggah materi", note: "PDF, slide, atau catatan. Bubi hanya menjawab dari sini.", href: base, done: notebooks.some((notebook) => notebook.sourceCount > 0) },
    { label: "Belajar bareng Bubi", note: "Tanya, lalu cek halaman sumbernya.", href: withSources ? `${base}/companion` : base, done: false },
    { label: "Main game dari materi", note: "Latihan soal yang dibuat dari sumbermu.", href: withSources ? `/game/${withSources.id}` : base, done: (stats.data?.sessionsPlayed ?? 0) > 0 || Boolean(stats.data?.lastPlayDate) },
    { label: "Jelajahi ruang 3D", note: "Semua fitur dalam satu ruangan, dengan tur singkat.", href: withSources ? `${base}/world` : base, done: false },
  ];
  const next = steps.findIndex((step) => !step.done);
  return (
    <section aria-labelledby="start-guide" className="rounded-3xl border bg-card p-4 shadow-sm" data-reveal-card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-navy" id="start-guide">Mulai dari sini</h2>
          <p className="text-xs text-muted-foreground">Lima langkah pertama di Deep Notes.</p>
        </div>
        <Button aria-label="Sembunyikan panduan" onClick={() => { localStorage.setItem(HIDDEN_KEY, "1"); setHidden(true); }} size="icon-sm" type="button" variant="ghost"><X aria-hidden="true" /></Button>
      </div>
      <ol className="mt-3 space-y-1.5">
        {steps.map((step, index) => (
          <li key={step.label}>
            <Link className={`group flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-muted ${index === next ? "bg-secondary/70" : ""}`} to={step.href}>
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${step.done ? "bg-teal text-white" : index === next ? "bg-navy text-white" : "bg-muted text-muted-foreground"}`}>{step.done ? <Check className="size-4" /> : index + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${step.done ? "text-muted-foreground line-through" : "text-navy"}`}>{step.label}</span>
                <span className="block text-xs leading-4 text-muted-foreground">{step.note}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              {step.done && <span className="sr-only">(selesai)</span>}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
