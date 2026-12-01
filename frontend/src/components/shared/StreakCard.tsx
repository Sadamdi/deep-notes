import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { UserStats } from "@deep-notes/shared";
import { Flame } from "lucide-react";
import { api } from "@/lib/api";
import { consumeStreakCelebration } from "@/lib/streakCelebration";
import { Button } from "@/components/ui/button";

const tiers = [
  { min: 100, label: "100+ hari", numberColor: "#f20000", background: "linear-gradient(155deg,#f20000 7%,#f8532e 28%,#ffa55c 64%)", backgroundArt: "/assets/streak-100-bg.svg", mascot: "/assets/streak-100-bubi.svg" },
  { min: 50, label: "50–99 hari", numberColor: "#ffe08a", background: "linear-gradient(155deg,#ef531f,#ffe14c)", backgroundArt: "/assets/streak-50-bg.svg", mascot: "/assets/streak-50-bubi.svg" },
  { min: 25, label: "25–49 hari", numberColor: "#a796f2", background: "linear-gradient(155deg,#a796f2,#bcebdc)", backgroundArt: "/assets/streak-25-bg.svg", mascot: "/assets/streak-25-bubi.svg" },
  { min: 1, label: "1–24 hari", numberColor: "#25b7a7", background: "linear-gradient(155deg,#25b7a7,#bcebdc)", backgroundArt: "/assets/streak-1-bg.svg", mascot: "/assets/streak-1-bubi.svg" },
] as const;

function streakTier(days: number) {
  return tiers.find((tier) => days >= tier.min);
}

export function StreakCard({ className = "" }: { className?: string }) {
  const stats = useQuery({ queryKey: ["me", "stats"], queryFn: () => api<UserStats>("/me/stats") });
  const [celebrating, setCelebrating] = useState(false);
  const checkedStreak = useRef<number | null>(null);

  useEffect(() => {
    if (!stats.data || stats.isFetching || checkedStreak.current === stats.data.streak) return;
    setCelebrating(consumeStreakCelebration(stats.data.streak));
    checkedStreak.current = stats.data.streak;
  }, [stats.data, stats.isFetching]);

  if (stats.isPending) return <section aria-busy="true" className={`rounded-3xl border bg-card p-5 ${className}`} data-reveal-card><p className="text-sm text-muted-foreground">Memuat streak belajar…</p></section>;
  if (stats.isError) return <section className={`rounded-3xl border border-destructive/30 bg-card p-5 ${className}`} aria-label="Streak belajar" data-reveal-card><h2 className="font-bold text-navy">Streak belum berhasil dimuat</h2><p className="mt-1 text-sm text-muted-foreground">{stats.error.message}</p><Button className="mt-3" onClick={() => void stats.refetch()} size="sm" variant="outline">Coba lagi</Button></section>;

  const days = stats.data.streak;
  const tier = streakTier(days);
  const nextGoal = [3, 7, 25, 50, 100, 200, 365].find((goal) => goal > days) ?? days + 1;
  return (
    <section aria-label={`Streak belajar ${days} hari`} className={`overflow-hidden rounded-3xl border bg-card p-4 sm:p-5 ${className}`} data-celebrating={celebrating ? "true" : undefined} data-reveal-card>
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><Flame aria-hidden="true" className="size-4 text-warning-foreground"/>Streak belajar</div>
      <div className="streak-card__art relative mx-auto aspect-[12/7] w-full max-w-[340px] overflow-hidden rounded-[28px] border-4 border-white" style={{ background: tier?.background ?? "#bcebdc" }}>
        {tier ? <>
          <img alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" src={tier.backgroundArt}/>
          <span aria-hidden="true" className="streak-card__number absolute inset-x-0 top-[3%] z-10 text-center font-black leading-none drop-shadow-[0_4px_4px_rgba(0,0,0,0.25)]" style={{ color: tier.numberColor }}>{days}</span>
          <span aria-hidden="true" className="streak-card__mascot absolute left-1/2 top-[43%] w-[90%] -translate-x-1/2"><img alt="" className="w-full" src={tier.mascot}/></span>
        </> : <img alt="Bubi siap menemani streak belajar pertamamu" className="streak-card__mascot streak-card__mascot--solo absolute inset-0 h-full w-full object-cover" src="/assets/streak-0.svg"/>}
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-bold text-navy">{days} hari</p>
        <p className="text-xs text-muted-foreground">{tier?.label ?? "Mulai streak pertamamu"}</p>
      </div>
      {/* progress to the next milestone, and whether today already counts */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-navy">Menuju {nextGoal} hari</span><span className="text-muted-foreground">{days}/{nextGoal}</span></div>
        <div aria-label={`Progres streak ${days} dari ${nextGoal} hari`} aria-valuemax={nextGoal} aria-valuemin={0} aria-valuenow={days} className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar"><div className="h-full rounded-full bg-gradient-to-r from-teal to-warning transition-[width] duration-700" style={{ width: `${Math.max(days ? 6 : 0, Math.round((days / nextGoal) * 100))}%` }}/></div>
        <p className={`text-xs ${stats.data.playedToday ? "font-semibold text-cite" : "text-muted-foreground"}`}>{stats.data.playedToday ? "Hari ini sudah dihitung. Lanjutkan besok untuk menambah streak." : "Hari ini belum dihitung: kerjakan satu kuis, latihan, atau ronde game."}</p>
      </div>
      {celebrating && <p className="mt-2 text-sm font-semibold text-cite" role="status">Streak bertambah menjadi {days} hari. Hebat, lanjutkan besok!</p>}
      <p className="mt-2 text-xs text-muted-foreground">Streak terbaik: {stats.data.bestStreak} hari</p>
    </section>
  );
}
