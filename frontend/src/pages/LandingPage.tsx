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
      <header className="px-5 py-5 lg:hidden">
        <Brand />
      </header>
      <section className="mx-auto max-w-lg px-5 pb-10 pt-2 lg:hidden">
        <h1 className="text-[28px] font-bold text-navy">Deep Notes</h1>
        <p className="mt-2 text-muted-foreground">Belajar bareng dari materi kuliah</p>
        <div className="mt-7 flex items-start gap-2 rounded-xl bg-card p-3">
          <p className="text-sm leading-5 text-navy">Unggah materi, tanya AI, dan berlatih bersama Bubi.</p>
          <img alt="" className="landing-mobile-bubi -mb-7 h-16 w-auto shrink-0" src="/assets/bubi-idle.svg" />
        </div>
        <div className="mt-16 grid gap-2">
          <Button asChild className="justify-start" size="lg"><Link to="/register">Mulai belajar</Link></Button>
          <Button asChild className="justify-start bg-secondary text-navy hover:bg-secondary/80" size="lg"><Link to="/login">Masuk</Link></Button>
        </div>
      </section>
      <section className="landing-hero relative isolate hidden min-h-[clamp(34rem,48.33vw,52rem)] items-center overflow-hidden px-[3.75%] py-24 text-white lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute left-[48.5%] top-[32%] w-[55.5%]">
            <img alt="" className="landing-bubi" fetchPriority="high" src="/assets/landing-bubi-face.svg" />
          </div>
          <img alt="" className="absolute right-[4.2%] top-[13.5%] w-[15%]" src="/assets/landing-bubbles.svg" />
          <img alt="" className="absolute left-[84.9%] top-[17.5%] w-[3.5%]" src="/assets/landing-orb-small.svg" />
          <img alt="" className="absolute -left-[3.25%] top-[9.8%] w-[11%]" src="/assets/landing-orb-edge.svg" />
          <img alt="" className="absolute left-[49.3%] top-[42.5%] w-[8.2%]" src="/assets/landing-orb-face.svg" />
          <img alt="" className="absolute left-[62.8%] top-[9.8%] w-[4.5%]" src="/assets/landing-orb-top.svg" />
          <img alt="" className="absolute left-[-3.8%] top-[74%] w-[19.2%]" src="/assets/landing-orb-bottom.svg" />
        </div>
        <Button asChild className="absolute right-[3%] top-8 rounded-full bg-navy/75 px-8 text-white hover:bg-navy" size="lg">
          <Link to="/login">Sign In</Link>
        </Button>
        <div className="relative w-[46%] max-w-3xl">
          <h1 className="text-[clamp(2.5rem,4.4vw,5rem)] font-bold leading-none tracking-tight">Pahami materi kuliah <span className="block text-[#7cf6cf]">bareng Bubi.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-7 text-white xl:text-xl">Unggah bahan kuliah, pelajari konsep langkah demi langkah, dan uji pemahamanmu lewat kuis.</p>
          <Button asChild className="mt-8 rounded-full border border-white/40 bg-navy/60 text-white hover:bg-navy" size="lg">
            <Link to="/register">Mulai belajar<ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>
      </section>
      <section className="hidden grid-cols-3 gap-7 px-[3.75%] py-12 lg:grid">
        {benefits.map(({ icon: Icon, title, description }) => (
          <article className="rounded-2xl border-4 border-white bg-[#25b7a7] p-5 text-navy" key={title}>
            <Icon aria-hidden="true" className="size-5" />
            <h2 className="mt-3 font-bold">{title}</h2>
            <p className="mt-2 text-sm leading-6">{description}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
