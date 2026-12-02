import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useLocation } from "react-router";
import type { Animation, Emotion } from "@deep-notes/shared";
import { BubiMascot } from "@/components/shared/BubiMascot";

type Scene = { match: RegExp; emotion: Emotion; line: string; moves: readonly Animation[] };

// Game, quiz, companion and classroom screens are left out: they already have their own Bubi stage.
const scenes: readonly Scene[] = [
  { match: /^\/(home|following|saved)$/, emotion: "senang", line: "Hai! Mau lanjut belajar apa hari ini?", moves: ["wave", "nod", "jump"] },
  { match: /^\/library$/, emotion: "antusias", line: "Pilih bidangmu, aku sudah siapkan materinya.", moves: ["hold_magnifier", "read_book", "thumbs_up"] },
  { match: /^\/discover$/, emotion: "antusias", line: "Cari ruang belajar yang cocok untukmu.", moves: ["hold_magnifier", "point_left", "lean_in"] },
  { match: /^\/workspaces$/, emotion: "senang", line: "Pilih ruang belajarmu.", moves: ["point_up", "wave", "nod"] },
  { match: /^\/workspaces\/new$/, emotion: "antusias", line: "Beri judul yang jelas supaya teman mudah menemukan.", moves: ["write_on_board", "thumbs_up", "lean_in"] },
  { match: /^\/workspaces\/[^/]+\/team$/, emotion: "semangat", line: "Lihat topik yang masih perlu diulang bersama.", moves: ["point_up", "clap", "think"] },
  { match: /^\/workspaces\/[^/]+\/notes$/, emotion: "senang", line: "Catat dengan kata-katamu sendiri.", moves: ["write_on_board", "nod", "thumbs_up"] },
  { match: /^\/workspaces\/[^/]+\/discussion$/, emotion: "antusias", line: "Ada yang mau ditanyakan ke teman?", moves: ["raise_hand", "lean_in", "nod"] },
  { match: /^\/workspaces\/[^/]+\/(visualization|sources\/[^/]+\/map)$/, emotion: "antusias", line: "Ikuti hubungan antar konsepnya.", moves: ["point_left", "think", "hold_magnifier"] },
  { match: /^\/workspaces\/[^/]+$/, emotion: "senang", line: "Aku bantu baca materinya. Tanyakan saja.", moves: ["read_book", "point_left", "nod"] },
  { match: /^\/(profile|users\/[^/]+)$/, emotion: "semangat", line: "Jaga streak belajarmu!", moves: ["celebrate", "dance", "thumbs_up"] },
  { match: /^\/friends$/, emotion: "senang", line: "Belajar lebih seru bareng teman.", moves: ["wave", "clap", "jump"] },
  { match: /^\/(studio|studio\/preview\/[^/]+)$/, emotion: "antusias", line: "Tulis ulang yang sudah kamu pahami.", moves: ["write_on_board", "think", "thumbs_up"] },
  { match: /^\/account$/, emotion: "idle", line: "Atur akunmu dengan tenang.", moves: ["nod", "wave"] },
];

const MOVE_EVERY_MS = 6000;

/** Things Bubi says when asked. Written lines, not AI answers. */
const talk: readonly { say: string; emotion: Emotion; move: Animation }[] = [
  { say: "Semangat! Satu halaman lagi pasti bisa.", emotion: "semangat", move: "celebrate" },
  { say: "Tips: jelaskan ulang pakai kata-katamu sendiri.", emotion: "antusias", move: "point_up" },
  { say: "Capek? Tarik napas dulu, aku tunggu.", emotion: "senang", move: "nod" },
  { say: "Cek halaman sumbernya biar yakin, ya.", emotion: "antusias", move: "hold_magnifier" },
  { say: "Kita main game sebentar, yuk!", emotion: "semangat", move: "dance" },
  { say: "Aku di sini kalau kamu bingung.", emotion: "senang", move: "wave" },
];
const HIDDEN_KEY = "deep-notes:bubi-buddy-hidden";

export const buddySceneFor = (pathname: string) => scenes.find((scene) => scene.match.test(pathname));

function readHidden() {
  try { return window.localStorage.getItem(HIDDEN_KEY) === "1"; } catch { return false; }
}

function storeHidden(value: boolean) {
  try { window.localStorage.setItem(HIDDEN_KEY, value ? "1" : "0"); } catch { /* the choice just lasts for this visit */ }
}

export function BubiBuddy() {
  const { pathname } = useLocation();
  const scene = buddySceneFor(pathname);
  const [turn, setTurn] = useState(0);
  const [hidden, setHidden] = useState(readHidden);
  const [speakingFor, setSpeakingFor] = useState("");
  const [chat, setChat] = useState(-1);

  useEffect(() => {
    setTurn(0);
    setChat(-1);
    setSpeakingFor(pathname);
    const move = window.setInterval(() => setTurn((value) => value + 1), MOVE_EVERY_MS);
    const quiet = window.setTimeout(() => setSpeakingFor(""), MOVE_EVERY_MS);
    return () => { window.clearInterval(move); window.clearTimeout(quiet); };
  }, [pathname]);

  if (!scene) return null;
  const line = chat >= 0 ? talk[chat % talk.length] : undefined;

  const toggle = (value: boolean) => { setHidden(value); storeHidden(value); };

  if (hidden) {
    return <button className="fixed bottom-20 right-3 z-20 rounded-full border bg-card px-3 py-2 text-xs font-semibold text-navy shadow-md lg:z-50 lg:bottom-4 lg:left-4 lg:right-auto" onClick={() => toggle(false)} type="button">Panggil Bubi</button>;
  }

  // on wide screens Bubi and its bubble stay inside the 120px navigation rail column (bubble above Bubi), so neither covers page buttons
  return (
    <aside aria-label="Bubi, teman belajar" className="pointer-events-none fixed bottom-20 right-2 z-20 flex items-end gap-2 lg:z-50 lg:bottom-1 lg:left-3 lg:right-auto lg:flex-col lg:items-start lg:gap-1">
      {speakingFor === pathname && <p className="mb-8 max-w-44 rounded-2xl rounded-br-sm border bg-card px-3 py-2 text-xs leading-5 text-navy shadow-md lg:mb-0 lg:max-w-[112px] lg:rounded-br-2xl lg:rounded-bl-sm lg:px-2.5 lg:text-[11px] lg:leading-4">{line?.say ?? scene.line}</p>}
      <div className="relative">
        <button aria-label="Sembunyikan Bubi" className="pointer-events-auto absolute -top-2 -left-2 grid size-6 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm" onClick={() => toggle(true)} type="button"><X aria-hidden="true" className="size-3" /></button>
        <button aria-label="Ajak Bubi bergerak" className="pointer-events-auto block cursor-pointer rounded-2xl" onClick={() => { setTurn((value) => value + 1); setChat((value) => value + 1); setSpeakingFor(pathname); }} type="button">
          <BubiMascot animation={line?.move ?? scene.moves[turn % scene.moves.length]} animationKey={`${pathname}:${turn}`} className="h-24 sm:h-32 lg:h-24" decorative three emotion={line?.emotion ?? scene.emotion} speaking={speakingFor === pathname && chat >= 0} entering={turn === 0} />
        </button>
      </div>
    </aside>
  );
}
