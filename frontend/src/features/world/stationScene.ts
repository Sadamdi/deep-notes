// What the camera finds at each corner: the workspace's own materials, notes, messages and progress as 3D objects.
import * as THREE from "three";
import type { Station } from "./worldLayout";

export type RoomContent = {
  sources: { id: string; title: string; kind: string }[];
  notes: { id: string; title: string }[];
  messages: { id: string; author: string; body: string }[];
  members: { name: string; score: number }[];
};

export const emptyContent: RoomContent = { sources: [], notes: [], messages: [], members: [] };

export type StationScene = {
  group: THREE.Group;
  eye: THREE.Vector3;
  aim: THREE.Vector3;
  /** game corner only: slide the monitor carousel, show a status line, and where its screen is */
  swipe?: (direction: number) => void;
  status?: (text: string) => void;
  screen?: { centre: THREE.Vector3; facing: THREE.Vector3 };
  update: (seconds: number) => void;
  pick: (ray: THREE.Raycaster) => string | null;
  dispose: () => void;
};

const KIND_COLORS: Record<string, string> = { pdf: "#d96c5f", pptx: "#f2a63b", docx: "#4a90d9", csv: "#7ab55c", xlsx: "#7ab55c", text: "#8f6fd8", link: "#25b8a8", image: "#e07fb0", audio: "#5f8fa8" };
export const GAME_TILES = [
  { key: "mcq", label: "Pilihan ganda" }, { key: "tf", label: "Benar / salah" }, { key: "fill", label: "Isi yang hilang" },
  { key: "order", label: "Urutkan" }, { key: "match", label: "Pasangkan" }, { key: "guess_page", label: "Tebak halaman" }, { key: "teach", label: "Ajari Bubi" },
] as const;

const GAME_NOTES: Record<string, string> = {
  mcq: "Pilih satu jawaban yang benar.",
  tf: "Benar atau salah? Putuskan cepat.",
  fill: "Lengkapi kata yang hilang.",
  order: "Susun langkah sesuai urutan.",
  match: "Pasangkan istilah dengan artinya.",
  guess_page: "Tebak halaman sumbernya.",
  teach: "Jelaskan materi ke Bubi.",
};
const GAME_COLORS = ["#f4795b", "#a78bfa", "#f2a63b", "#14a098", "#4a90d9", "#e07fb0", "#7ab55c"];

export const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Height of a bar for a score, relative to the best one, never invisible. */
export const barHeight = (score: number, best: number) => 0.08 + (best > 0 ? (score / best) * 0.8 : 0);

const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return 1 - (1 - c) ** 3; };

function texture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function writeLines(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, line: number, max: number) {
  let row = "";
  let count = 0;
  for (const word of text.split(/\s+/)) {
    const trial = row ? `${row} ${word}` : word;
    if (context.measureText(trial).width > width && row) {
      context.fillText(row, x, y + count * line);
      row = word;
      count += 1;
      if (count >= max) return;
    } else row = trial;
  }
  context.fillText(shorten(row, 40), x, y + count * line);
}

function card(text: string, width: number, height: number, background: string, color = "#163c49", size = 40) {
  const map = texture(Math.round(width * 360), Math.round(height * 360), (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, context.canvas.width, context.canvas.height);
    context.fillStyle = color;
    context.font = `700 ${size}px system-ui, sans-serif`;
    context.textBaseline = "top";
    writeLines(context, text, 18, 16, context.canvas.width - 36, size * 1.2, Math.max(1, Math.floor((context.canvas.height - 24) / (size * 1.2))));
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, transparent: true }));
}

const solid = (w: number, h: number, d: number, color: THREE.ColorRepresentation) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));

export function buildStationScene(station: Station, content: RoomContent): StationScene {
  const group = new THREE.Group();
  group.position.set(station.x, 0, station.z);
  // same orientation as the furniture: local +z points into the room
  group.lookAt(0, 0, station.z < 0 ? station.z + 6 : 0);
  const updates: ((t: number) => void)[] = [];
  const pickable: { object: THREE.Object3D; id: string }[] = [];
  const scenePlus: Partial<Pick<StationScene, "swipe" | "status" | "screen">> & { current?: () => string } = {};
  let chosen = "";
  let eye = new THREE.Vector3(0, 1.7, 3.2);
  let aim = new THREE.Vector3(0, 1.15, 0);

  const heading = card(station.label, 1.7, 0.24, "#163c49", "#ffffff", 52);
  heading.position.set(0, 2.45, 0.4);
  group.add(heading);
  const empty = (text: string, y: number, z: number) => {
    const note = card(text, 1.5, 0.35, "#ffffff", "#5c7a82", 36);
    note.position.set(0, y, z);
    group.add(note);
  };

  if (station.key === "learn") {
    const back = solid(2.4, 2.1, 0.12, "#a97b46");
    back.position.set(0, 1.1, 0.34);
    group.add(back);
    for (const y of [0.32, 1.02, 1.72]) { const plank = solid(2.3, 0.07, 0.32, "#c8975f"); plank.position.set(0, y - 0.3, 0.52); group.add(plank); }
    content.sources.slice(0, 18).forEach((source, index) => {
      const column = index % 6;
      const row = Math.floor(index / 6);
      const book = new THREE.Group();
      const body = solid(0.3, 0.58, 0.24, KIND_COLORS[source.kind] ?? "#8f6fd8");
      const spine = card(shorten(source.title.replace(/^(Wikipedia|Jurnal PLOS) - /, ""), 34), 0.54, 0.26, "#ffffffee", "#163c49", 30);
      spine.rotation.z = Math.PI / 2;
      spine.position.z = 0.125;
      book.add(body, spine);
      const home = new THREE.Vector3(-0.9 + column * 0.36, 1.72 - row * 0.7, 0.54);
      book.position.set(home.x, home.y + 1.2, home.z);
      group.add(book);
      pickable.push({ object: body, id: source.id });
      const title = card(source.title, 1.5, 0.42, "#fff7d6", "#163c49", 36);
      title.position.set(0, 0.16, 0.95);
      title.visible = false;
      group.add(title);
      updates.push((t) => {
        // books drop onto the shelf one after another; the chosen one slides out and tilts
        const drop = ease((t - index * 0.07) / 0.5);
        const out = chosen === source.id ? 0.42 : 0;
        book.position.y = home.y + (1 - drop) * 1.2;
        book.position.z += (home.z + out - book.position.z) * 0.18;
        book.rotation.y += ((chosen === source.id ? -0.5 : 0) - book.rotation.y) * 0.18;
        book.visible = t >= index * 0.07;
        title.visible = chosen === source.id;
      });
    });
    if (!content.sources.length) empty("Rak masih kosong. Unggah materi pertama.", 1.2, 0.7);
  } else if (station.key === "notes" || station.key === "companion" || station.key === "discussion") {
    eye = new THREE.Vector3(0, 3.6, 1.75);
    aim = new THREE.Vector3(0, 1.3, 0.05);
    const top = solid(2.2, 0.06, 1.35, "#d9b37e");
    top.position.set(0, 1.26, 0);
    group.add(top);
    heading.position.set(0, 1.5, -0.8);
    const items = station.key === "notes" ? content.notes.map((note) => note.title)
      : station.key === "discussion" ? content.messages.slice(-4).map((message) => `${message.author}: ${message.body}`)
      : ["Apa ide utamanya?", ...content.sources.slice(0, 3).map((source) => `Jelaskan ${shorten(source.title.replace(/^(Wikipedia|Jurnal PLOS) - /, ""), 26)}`)];
    const bubble = station.key !== "notes";
    items.slice(0, 6).forEach((text, index) => {
      const sheet = card(shorten(text, 70), bubble ? 0.92 : 0.6, bubble ? 0.3 : 0.5, bubble ? (index % 2 ? "#bcebda" : "#ffffff") : "#fffdf2", "#163c49", bubble ? 30 : 34);
      const x = bubble ? (index % 2 ? 0.5 : -0.5) : -0.7 + (index % 3) * 0.7;
      const z = bubble ? -0.35 + Math.floor(index / 2) * 0.55 : -0.3 + Math.floor(index / 3) * 0.58;
      sheet.rotation.x = -Math.PI / 2 + (bubble ? 0.35 : 0);
      group.add(sheet);
      updates.push((t) => {
        const arrive = ease((t - 0.2 - index * 0.18) / 0.6);
        sheet.visible = t >= 0.2 + index * 0.18;
        sheet.position.set(x, 1.31 + (bubble ? 0.12 + Math.sin(t * 2 + index) * 0.02 : index * 0.002) + (1 - arrive) * 1.1, z);
        sheet.rotation.z = (1 - arrive) * 0.8 * (index % 2 ? 1 : -1) + (bubble ? 0 : (index % 2 ? 0.05 : -0.05));
      });
    });
    if (!items.length) empty(station.key === "notes" ? "Belum ada catatan. Tulis yang pertama." : "Belum ada pesan. Mulai obrolannya.", 1.65, 0.2);
  } else if (station.key === "team") {
    const board = solid(2.4, 1.6, 0.08, "#f4faf8");
    board.position.set(0, 1.25, 0.14);
    group.add(board);
    const members = content.members.slice(0, 5);
    const best = Math.max(0, ...members.map((member) => member.score));
    members.forEach((member, index) => {
      const x = -0.9 + index * 0.45;
      const height = barHeight(member.score, best);
      const bar = solid(0.26, 1, 0.14, ["#25b8a8", "#8f6fd8", "#f2a63b", "#d96c5f", "#4a90d9"][index]!);
      const name = card(shorten(member.name, 10), 0.42, 0.14, "#ffffff", "#163c49", 30);
      const score = card(String(member.score), 0.26, 0.14, "#163c49", "#ffffff", 32);
      name.position.set(x, 0.55, 0.22);
      group.add(bar, name, score);
      updates.push((t) => {
        const grow = ease((t - 0.3 - index * 0.2) / 0.8);
        bar.scale.y = Math.max(0.01, height * grow);
        bar.position.set(x, 0.65 + (height * grow) / 2, 0.24);
        score.position.set(x, 0.65 + height * grow + 0.12, 0.26);
      });
    });
    if (!members.length) empty("Belum ada aktivitas.", 1.25, 0.3);
  } else if (station.key === "class") {
    const topics = content.sources.slice(0, 6).map((source) => shorten(source.title.replace(/^(Wikipedia|Jurnal PLOS) - /, ""), 30));
    const frame = solid(2.5, 1.65, 0.08, "#b98a54");
    frame.position.set(0, 1.3, 0.13);
    group.add(frame);
    const slate = solid(2.3, 1.45, 0.05, "#24544a");
    slate.position.set(0, 1.3, 0.17);
    group.add(slate);
    (topics.length ? topics : ["Papan masih kosong"]).forEach((topic, index) => {
      const line = card(topic, 1.9, 0.19, "#24544a", "#eafff6", 36);
      line.position.set(0, 1.85 - index * 0.22, 0.205);
      group.add(line);
      // chalk writing: each line is revealed from left to right
      updates.push((t) => {
        const wrote = ease((t - 0.3 - index * 0.35) / 0.6);
        line.visible = wrote > 0.01;
        line.scale.x = Math.max(0.01, wrote);
        line.position.x = -0.95 * (1 - wrote);
      });
    });
  } else {
    // the arcade monitor is a carousel: one game fills the screen, its neighbours float beside it
    eye = new THREE.Vector3(0, 1.45, 2.3);
    aim = new THREE.Vector3(0, 1.22, 0);
    heading.position.set(0, 2.2, 0.4);
    // games draw on every ready source of the workspace, so the screen names the whole shelf
    const material = content.sources.length ? `${content.sources.length} materi kelompok` : "materi workspace";
    let current = 0;
    let slid = -10;
    let direction = 1;
    let line = "";
    const drawScreen = (context: CanvasRenderingContext2D) => {
      const { width, height } = context.canvas;
      const game = GAME_TILES[current]!;
      const glow = context.createLinearGradient(0, 0, 0, height);
      glow.addColorStop(0, "#0f3f4b");
      glow.addColorStop(1, "#06222b");
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
      context.fillStyle = GAME_COLORS[current]!;
      context.fillRect(0, 0, width, 14);
      context.textBaseline = "top";
      context.fillStyle = "#7ff5d8";
      context.font = "600 22px system-ui, sans-serif";
      context.fillText(`GAME ${current + 1} / ${GAME_TILES.length}`, 22, 30);
      context.fillStyle = "#ffffff";
      context.font = "800 46px system-ui, sans-serif";
      context.fillText(game.label, 22, 62);
      context.font = "500 24px system-ui, sans-serif";
      context.fillStyle = "#cdeee6";
      context.fillText(GAME_NOTES[game.key] ?? "", 22, 122);
      context.fillText(`Soal dari: ${material}`, 22, 154);
      context.font = "800 24px system-ui, sans-serif";
      const call = line || "▶  Klik untuk main";
      context.fillStyle = GAME_COLORS[current]!;
      context.fillRect(22, height - 64, Math.min(width - 44, context.measureText(call).width + 28), 44);
      context.fillStyle = "#ffffff";
      context.fillText(call, 36, height - 54);
      context.fillStyle = "rgba(255,255,255,0.08)";
      for (let y = 0; y < height; y += 4) context.fillRect(0, y, width, 1);
    };
    const screenMap = texture(420, 300, drawScreen);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.56), new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false }));
    screen.position.set(0, 1.2, 0.405);
    group.add(screen);
    const redraw = () => { const context = (screenMap.image as HTMLCanvasElement).getContext("2d"); if (context) drawScreen(context); screenMap.needsUpdate = true; };
    pickable.push({ object: screen, id: "game:play" });
    const sides = [-1, 1].map((side) => {
      const panel = card("", 0.5, 0.34, "#ffffff", "#ffffff", 26);
      panel.position.set(side * 0.84, 1.22, 0.42);
      panel.rotation.y = -side * 0.5;
      panel.scale.setScalar(0.86);
      group.add(panel);
      pickable.push({ object: panel, id: side < 0 ? "game:prev" : "game:next" });
      const arrow = card(side < 0 ? "‹" : "›", 0.16, 0.22, "#163c49", "#ffffff", 64);
      arrow.position.set(side * 1.13, 1.25, 0.62);
      arrow.rotation.y = -side * 0.45;
      group.add(arrow);
      pickable.push({ object: arrow, id: side < 0 ? "game:prev" : "game:next" });
      return { panel, side, arrow };
    });
    const paintSides = () => sides.forEach(({ panel, side }) => {
      const index = (current + side + GAME_TILES.length) % GAME_TILES.length;
      const surface = panel.material as THREE.MeshBasicMaterial;
      surface.map?.dispose();
      surface.map = texture(180, 122, (context) => {
        // a quiet preview card: dark like the monitor, the game's colour only as an accent
        context.fillStyle = "#123540";
        context.fillRect(0, 0, 180, 122);
        context.fillStyle = GAME_COLORS[index]!;
        context.fillRect(0, 0, 180, 10);
        context.fillStyle = "#9fc9c4";
        context.font = "600 15px system-ui, sans-serif";
        context.textBaseline = "top";
        context.fillText(`GAME ${index + 1} / ${GAME_TILES.length}`, 12, 22);
        context.fillStyle = "#ffffff";
        context.font = "700 24px system-ui, sans-serif";
        writeLines(context, GAME_TILES[index]!.label, 12, 46, 156, 28, 2);
      });
      surface.needsUpdate = true;
    });
    paintSides();
    const slide = (step: number) => {
      current = (current + step + GAME_TILES.length) % GAME_TILES.length;
      direction = step;
      slid = clock;
      line = "";
      redraw();
      paintSides();
    };
    let clock = 0;
    updates.push((t) => {
      clock = t;
      // the new game slides in from the side it came from, the neighbours bob gently
      const arrive = ease((t - slid) / 0.35);
      screen.position.x = direction * 0.12 * (1 - arrive);
      (screen.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.6 * arrive;
      (screen.material as THREE.MeshBasicMaterial).transparent = arrive < 1;
      sides.forEach(({ panel, side, arrow }, index) => {
        panel.position.y = 1.22 + Math.sin(t * 1.7 + index * 1.4) * 0.03;
        arrow.position.x = side * (1.13 + Math.max(0, Math.sin(t * 3)) * 0.03);
      });
    });
    scenePlus.swipe = slide;
    scenePlus.status = (text) => { if (text !== line) { line = text; redraw(); } };
    scenePlus.current = () => GAME_TILES[current]!.key;
    group.updateMatrixWorld(true);
    scenePlus.screen = { centre: screen.getWorldPosition(new THREE.Vector3()), facing: new THREE.Vector3(0, 0, 1).transformDirection(group.matrixWorld) };
  }

  group.updateMatrixWorld(true);
  return {
    group,
    eye: group.localToWorld(eye),
    aim: group.localToWorld(aim),
    update: (seconds) => updates.forEach((step) => step(seconds)),
    ...scenePlus,
    pick: (ray) => {
      const hit = ray.intersectObjects(pickable.map((item) => item.object), false)[0];
      const found = hit && pickable.find((item) => item.object === hit.object);
      if (!found) return null;
      if (found.id === "game:play") return `game:play:${scenePlus.current?.() ?? "mcq"}`;
      chosen = chosen === found.id ? "" : found.id;
      return found.id;
    },
    dispose: () => {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const surface = object.material as THREE.MeshBasicMaterial;
        surface.map?.dispose();
        surface.dispose();
      });
      group.removeFromParent();
    },
  };
}
