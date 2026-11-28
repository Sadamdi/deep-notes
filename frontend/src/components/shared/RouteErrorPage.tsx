import { ArrowLeft, Home, RotateCcw } from "lucide-react";
import { Link } from "react-router";
import { BubiMascot } from "@/components/shared/BubiMascot";
import { Button } from "@/components/ui/button";

export function RouteErrorPage() {
  return <RouteRecovery title="Halaman ini belum bisa dibuka" description="Terjadi kendala saat menyiapkan halaman. Coba muat ulang atau kembali ke beranda." retry />;
}

export function NotFoundPage() {
  return <RouteRecovery title="Halaman tidak ditemukan" description="Tautan ini mungkin sudah berubah atau tidak tersedia. Kamu bisa kembali ke beranda untuk melanjutkan belajar." />;
}

export function RouteRecovery({ title, description, retry = false }: { title: string; description: string; retry?: boolean }) {
  return (
    <main className="route-error-page">
      <section aria-labelledby="route-error-title" className="route-error-card">
        <Link aria-label="Deep Notes — Study Together" className="route-error-brand" to="/">
          <img alt="Deep Notes — Study Together" className="brand-wordmark-image" src="/assets/brand-wordmark-study-together.png" />
        </Link>
        <div className="route-error-art"><BubiMascot animation="wave" className="h-36 w-auto sm:h-44" decorative emotion="senang" /></div>
        <p className="route-error-code">Ruang belajar untuk kelompokmu</p>
        <h1 className="route-error-title" id="route-error-title">{title}</h1>
        <p className="route-error-copy">{description}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={() => window.history.back()} variant="outline"><ArrowLeft aria-hidden="true" />Kembali</Button>
          {retry && <Button onClick={() => window.location.reload()} variant="outline"><RotateCcw aria-hidden="true" />Muat ulang</Button>}
          <Button asChild><Link to="/"><Home aria-hidden="true" />Ke beranda</Link></Button>
        </div>
      </section>
    </main>
  );
}
