import type { ReactNode } from "react";
import { Link } from "react-router";
import { Brand } from "@/components/shared/Brand";

function AuthArtwork() {
  return (
    <div className="auth-art-canvas">
      <div className="auth-art-panel">
        <div className="auth-art-wave-wrap auth-art-head-rise">
          <div className="auth-art-wave-rotation">
            <img className="auth-art-wave" src="/assets/auth-wave.svg" alt="" />
          </div>
        </div>
        <img className="auth-art-orb-large" src="/assets/auth-orb-large.svg" alt="" />
        <img className="auth-art-orb-small" src="/assets/auth-orb-small.svg" alt="" />
        <img className="auth-art-orb-edge" src="/assets/auth-orb-edge.svg" alt="" />
        <img className="auth-art-orb-top" src="/assets/auth-orb-top.svg" alt="" />
        <Link aria-label="Deep Notes — Study Together" className="auth-art-wordmark" to="/">
          <img alt="Deep Notes — Study Together" className="brand-wordmark-image" src="/assets/brand-wordmark-study-together.png" />
        </Link>
      </div>
      <div className="auth-art-arm auth-art-arm--left">
        <img src="/assets/auth-wave-left-edge.svg" alt="" />
      </div>
      <div className="auth-art-arm auth-art-arm--right">
        <img src="/assets/auth-wave-right-edge.svg" alt="" />
      </div>
    </div>
  );
}

export function AuthFrame({ children, description, title }: {
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <main className="auth-page relative min-h-dvh overflow-hidden bg-auth-surface text-navy">
      <div aria-hidden="true" className="auth-mobile-bubbles">
        <img alt="" className="auth-mobile-bubble auth-mobile-bubble--one" src="/assets/auth-orb-large.svg" />
        <img alt="" className="auth-mobile-bubble auth-mobile-bubble--two" src="/assets/auth-orb-small.svg" />
        <img alt="" className="auth-mobile-bubble auth-mobile-bubble--three" src="/assets/auth-orb-edge.svg" />
      </div>
      <div className="mx-auto grid min-h-dvh max-w-[1440px] grid-cols-1 items-center xl:grid-cols-[minmax(0,1fr)_526px] xl:pr-[75px]">
        <div className="relative hidden h-dvh xl:block">
          <AuthArtwork />
        </div>
        <section className="relative z-10 mx-auto flex w-full max-w-[526px] flex-col justify-center px-5 py-8 sm:px-8 xl:px-0 xl:py-0">
          <div className="mb-8 xl:hidden"><Brand /></div>
          <header>
            <h1 className="text-[43px] font-bold leading-[1.15] tracking-[-0.035em] text-navy">{title}</h1>
            <p className="mt-2 text-[15px] leading-[26px] text-auth-subtle">{description}</p>
          </header>
          <div className="mt-8">{children}</div>
        </section>
      </div>
    </main>
  );
}

export function AuthDivider() {
  return (
    <div className="auth-or-divider" aria-label="or" role="separator">
      <img src="/assets/auth-or-divider.svg" alt="" />
      <span>or</span>
    </div>
  );
}
