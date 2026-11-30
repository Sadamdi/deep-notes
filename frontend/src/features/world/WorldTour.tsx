// First-visit tour: Bubi flies the camera to each corner and says what it is for, so nobody wonders what to do.
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { STATIONS, type Station } from "./worldLayout";

export const TOUR_DONE_KEY = "deep-notes:world-tour-done";

const PURPOSE: Record<string, string> = {
  learn: "Simpan PDF, slide, dan catatan kelompok di sini. Semua jawaban Bubi diambil dari buku di rak ini, lengkap dengan halamannya.",
  companion: "Masuk pintu ini untuk belajar bareng Bubi. Pilih Guru, Teman, atau Pelatih; Bubi menjelaskan sambil menggambar visual 3D dari materimu.",
  class: "Papan topik dari materimu: bab-bab utama ditulis di sini supaya kamu tahu urutan belajarnya.",
  game: "Geser layar monitor untuk memilih game, lalu klik untuk masuk. Soalnya dibuat dari materi kelompok dan dinilai dengan penjelasan.",
  discussion: "Ngobrol dengan anggota kelompok tentang materi, tanpa pindah aplikasi.",
  notes: "Tulis ringkasanmu sendiri dan tautkan ke halaman sumber.",
  team: "Lihat siapa yang sudah berkontribusi dan topik mana yang masih lemah di kelompok.",
};

type Step = { title: string; text: string; station: Station | null };
const STEPS: Step[] = [
  { title: "Selamat datang di ruang belajar!", text: "Ini ruang 3D untuk workspace kelompokmu. Aku Bubi. Aku antar keliling sebentar, ya.", station: null },
  ...STATIONS.map((station) => ({ title: station.label, text: PURPOSE[station.key] ?? station.hint, station })),
  { title: "Siap belajar!", text: "Jalan dengan WASD atau klik lantai, dekati sebuah sudut, lalu tekan E. Belum ada materi? Mulai dari Rak materi.", station: null },
];

export function WorldTour({ onShow, onDone }: { onShow: (station: Station | null) => void; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const step = STEPS[index]!;
  // only a step change moves the camera; onShow is a new function on every render of the page
  useEffect(() => { onShow(step.station); }, [index]);
  const finish = () => {
    localStorage.setItem(TOUR_DONE_KEY, "1");
    onShow(null);
    onDone();
  };
  const last = index === STEPS.length - 1;
  return (
    <section aria-label="Tur ruang belajar" aria-live="polite" className="world-tour absolute inset-x-3 bottom-16 z-20 mx-auto flex max-w-xl items-start sm:right-auto sm:mx-0 sm:max-w-sm gap-3 rounded-3xl border-2 border-white/80 bg-navy/95 p-4 text-white shadow-2xl" key={index}>
      <img alt="" className="h-16 w-auto shrink-0" src="/assets/bubi-senang.svg" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-mint">Tur {index + 1} / {STEPS.length}</p>
        <h3 className="text-lg font-bold">{step.title}</h3>
        <p className="mt-1 text-sm leading-6 text-white/90">{step.text}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {index > 0 && <Button onClick={() => setIndex(index - 1)} size="sm" type="button" variant="ghost" className="text-white hover:bg-white/10">Kembali</Button>}
          <Button onClick={() => (last ? finish() : setIndex(index + 1))} size="sm" type="button" variant="secondary">{last ? "Mulai jelajah" : "Lanjut"}</Button>
          {!last && <Button onClick={finish} size="sm" type="button" variant="ghost" className="text-white/80 hover:bg-white/10">Lewati tur</Button>}
        </div>
      </div>
    </section>
  );
}
