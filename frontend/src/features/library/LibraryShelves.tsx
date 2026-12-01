import { Atom, BookOpenText, Bot, Brain, Briefcase, Building2, Calculator, Code2, Construction, Dna, ExternalLink, FlaskConical, GraduationCap, HeartPulse, Megaphone, Palette, Pill, Scale, Search, Shield, Sigma, Sprout, Stethoscope, TrendingUp, Zap, type LucideIcon } from "lucide-react";
import type { LibraryField, LibraryItem } from "@deep-notes/shared";
import { Input } from "@/components/ui/input";
import { languageLabel } from "./queries";

const fieldIcons: Record<string, LucideIcon> = {
  stethoscope: Stethoscope, "heart-pulse": HeartPulse, pill: Pill, brain: Brain, dna: Dna, "flask-conical": FlaskConical, atom: Atom, sigma: Sigma,
  code: Code2, bot: Bot, shield: Shield, building: Building2, construction: Construction, zap: Zap, briefcase: Briefcase, calculator: Calculator,
  "trending-up": TrendingUp, scale: Scale, "graduation-cap": GraduationCap, sprout: Sprout, megaphone: Megaphone, palette: Palette,
};

export const FieldIcon = ({ icon, className }: { icon: string; className?: string }) => {
  const Icon = fieldIcons[icon] ?? BookOpenText;
  return <Icon aria-hidden="true" className={className} />;
};

/** Narrows the shelves to a search phrase (title, author, venue or field) and an optional field. */
export function filterFields(fields: LibraryField[], query: string, fieldId: string | null): LibraryField[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return fields
    .filter((field) => !fieldId || field.id === fieldId)
    .map((field) => ({
      ...field,
      items: field.items.filter((item) => {
        const haystack = `${field.name} ${item.title} ${item.summary} ${item.authors} ${item.venue} ${item.kind}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      }),
    }))
    .filter((field) => field.items.length > 0);
}

export function LibrarySearch({ query, onQuery, fields, fieldId, onField }: { query: string; onQuery: (value: string) => void; fields: LibraryField[]; fieldId: string | null; onField: (value: string | null) => void }) {
  return <div className="space-y-3">
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label="Cari materi di rak" className="pl-9" onChange={(event) => onQuery(event.target.value)} placeholder="Cari judul, bidang, atau topik… (misalnya hipertensi, Python, inflasi)" type="search" value={query} />
    </div>
    <div aria-label="Pilih bidang" className="flex gap-2 overflow-x-auto pb-1" role="group">
      <button aria-pressed={fieldId === null} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${fieldId === null ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`} onClick={() => onField(null)} type="button">Semua bidang</button>
      {fields.map((field) => <button aria-pressed={fieldId === field.id} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${fieldId === field.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`} key={field.id} onClick={() => onField(fieldId === field.id ? null : field.id)} type="button"><FieldIcon className="size-3.5" icon={field.icon}/>{field.name}</button>)}
    </div>
  </div>;
}

export function LibraryItemCard({ item, selected, onToggle, owned = false }: { item: LibraryItem; selected: boolean; onToggle: () => void; owned?: boolean }) {
  const journal = item.kind === "Jurnal";
  return <article className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-md ${selected ? "ring-2 ring-primary" : ""}`}>
    <div aria-hidden="true" className={`h-2 ${journal ? "bg-game-purple" : "bg-teal"}`} />
    <div className="flex flex-1 flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <span className={`rounded-full px-2 py-0.5 ${journal ? "bg-game-purple/15 text-navy" : "bg-teal/15 text-navy"}`}>{item.kind}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{languageLabel[item.language]}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{item.pageCount} halaman</span>
      </div>
      <h3 className="line-clamp-3 text-sm font-bold leading-5 text-navy">{item.title}</h3>
      <p className="line-clamp-3 text-xs leading-5 text-foreground/80">{item.summary}</p>
      <p className="line-clamp-2 text-[11px] leading-4 text-muted-foreground">{item.authors} · {item.venue} · {item.year}</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <a className="font-semibold text-teal underline-offset-2 hover:underline" href={item.licenseUrl} rel="noreferrer" target="_blank">{item.license}</a>
          <a className="inline-flex items-center gap-1 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" href={item.sourceUrl} rel="noreferrer" target="_blank">Sumber asli<ExternalLink aria-hidden="true" className="size-3"/></a>
        </div>
        {owned ? <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-navy">Sudah ada</span>
          : <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold text-navy hover:bg-muted">
            <input aria-label={`Pilih ${item.title}`} checked={selected} className="size-4 accent-primary" onChange={onToggle} type="checkbox"/>Pilih
          </label>}
      </div>
    </div>
  </article>;
}
