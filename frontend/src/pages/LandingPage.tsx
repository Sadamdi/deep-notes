import { ArrowRight, BookOpenText, Brain, Upload } from "lucide-react";
import { Link, Navigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/shared/Brand";
import { useAuthMe } from "@/features/auth/useAuth";

const benefits = [
  { icon: Upload, title: "Kumpulkan bahan", description: "Satukan PDF, slide, catatan, dan tautan dalam satu workspace." },
  { icon: BookOpenText, title: "Belajar dari sumber", description: "Tanyakan konsep dan buka bagian materi yang menjadi acuan." },
  { icon: Brain, title: "Uji pemahaman", description: "Buat latihan dari bahan yang sudah siap." },
];

export function LandingPage() {
  const auth = useAuthMe();
  if (auth.data) return <Navigate replace to="/home" />;

  return (
    <main className="min-h-dvh overflow-hidden bg-background">
      <header className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8">
        <Brand />
        <nav aria-label="Akun" className="flex items-center gap-2">
          <Button asChild size="sm" variant="ghost"><Link to="/login">Masuk</Link></Button>
          <Button asChild size="sm"><Link to="/register">Mulai belajar<ArrowRight aria-hidden="true" /></Link></Button>
        </nav>
      </header>
      <section className="landing-hero relative isolate flex min-h-[37rem] items-start overflow-hidden px-5 py-12 text-white sm:px-8 lg:min-h-[clamp(34rem,48.33vw,52rem)] lg:items-center lg:px-[3.75%] lg:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="landing-bubi-stage absolute left-[30%] top-[78%] w-[72%] sm:top-[70%] lg:left-[48.5%] lg:top-[32%] lg:w-[55.5%]">
            <img alt="" className="landing-bubi" fetchPriority="high" src="/assets/landing-bubi-face.svg" />
          </div>
          <div className="landing-bubble landing-bubble--cluster absolute right-[4.2%] top-[13.5%] w-[15%]"><img alt="" className="landing-bubble-art" src="/assets/landing-bubbles.svg" /></div>
          <div className="landing-bubble landing-bubble--small absolute left-[84.9%] top-[17.5%] w-[3.5%]"><img alt="" className="landing-bubble-art" src="/assets/landing-orb-small.svg" /></div>
          <div className="landing-bubble landing-bubble--edge absolute -left-[3.25%] top-[9.8%] w-[11%]"><img alt="" className="landing-bubble-art" src="/assets/landing-orb-edge.svg" /></div>
          <div className="landing-bubble landing-bubble--face absolute left-[49.3%] top-[42.5%] w-[8.2%]"><img alt="" className="landing-bubble-art" src="/assets/landing-orb-face.svg" /></div>
          <div className="landing-bubble landing-bubble--top absolute left-[62.8%] top-[9.8%] w-[4.5%]"><img alt="" className="landing-bubble-art" src="/assets/landing-orb-top.svg" /></div>
          <div className="landing-bubble landing-bubble--bottom absolute left-[-3.8%] top-[74%] w-[19.2%]"><img alt="" className="landing-bubble-art" src="/assets/landing-orb-bottom.svg" /></div>
        </div>
        <div className="relative z-10 mt-2 w-full max-w-[34rem] lg:mt-0 lg:w-[46%] lg:max-w-3xl">
          <p className="text-sm font-semibold text-white/90">Ruang belajar untuk kelompokmu</p>
          <h1 className="mt-5 text-[clamp(2.35rem,4.4vw,5rem)] font-bold leading-[1.02] tracking-tight">Pahami materi kuliah <span className="block text-secondary">bareng Bubi.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/95 sm:text-lg">Unggah bahan kuliah, pelajari konsep langkah demi langkah, dan uji pemahamanmu lewat kuis dari sumber kelompok.</p>
          <div className="mt-7 flex flex-wrap gap-3 lg:mt-8">
            <Button asChild className="bg-white text-navy hover:bg-secondary" size="lg">
              <Link to="/register">Mulai belajar<ArrowRight aria-hidden="true" /></Link>
            </Button>
            <Button asChild className="border border-white/60 bg-navy/35 text-white hover:bg-navy/70" size="lg" variant="outline">
              <Link to="/login">Saya sudah punya akun</Link>
            </Button>
          </div>
        </div>
      </section>
      <section aria-label="Cara belajar di Deep Notes" className="mx-auto grid max-w-[1440px] gap-4 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-3 lg:gap-6">
        {benefits.map(({ icon: Icon, title, description }) => (
          <article className="flex min-h-36 items-start gap-4 rounded-2xl border bg-card p-5 text-card-foreground" key={title}>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-navy"><Icon aria-hidden="true" className="size-5" /></span>
            <div>
              <h2 className="font-bold text-navy">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
            </div>
          </article>
        ))}
      </section>
      <footer className="border-t px-5 py-5 text-center text-xs text-muted-foreground">
        Deep Notes · Belajar bersama dari sumber kelompok.
      </footer>
    </main>
  );
}
