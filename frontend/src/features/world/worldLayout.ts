// Layout of the explorable workspace room. Plain data and maths, so it can be tested without WebGL.
export type Station = { key: string; label: string; hint: string; x: number; z: number; color: number; path: string };

export const ROOM = { halfWidth: 8, halfDepth: 6 };
export const REACH = 1.7;

export const STATIONS: readonly Station[] = [
  { key: "learn", label: "Rak materi", hint: "Unggah dan baca sumber kelompok.", x: -6, z: -4, color: 0x8f6fd8, path: "" },
  { key: "companion", label: "Pojok tanya Bubi", hint: "Minta Bubi menjelaskan dengan rujukan.", x: -2, z: -4.4, color: 0x25b8a8, path: "/companion" },
  { key: "class", label: "Papan tulis", hint: "Jelajahi peta topik bersama.", x: 2, z: -4.4, color: 0x1e4f49, path: "/class" },
  { key: "game", label: "Arena game", hint: "Latihan dan duel dari materi.", x: 6, z: -4, color: 0xf2a63b, path: "game" },
  { key: "discussion", label: "Meja diskusi", hint: "Ngobrol soal materi dengan anggota.", x: -5.4, z: 2.6, color: 0xd96c5f, path: "/discussion" },
  { key: "notes", label: "Meja catatan", hint: "Tulis catatanmu di samping sumber.", x: 0, z: 3.8, color: 0x4a90d9, path: "/notes" },
  { key: "team", label: "Papan kelompok", hint: "Kontribusi, progres, dan topik lemah.", x: 5.4, z: 2.6, color: 0x7ab55c, path: "/team" },
];

export const stationHref = (notebookId: string, station: Station) =>
  station.path === "game" ? `/game/${notebookId}` : `/workspaces/${notebookId}${station.path}`;

export function nearestStation(x: number, z: number, reach = REACH): Station | null {
  let best: Station | null = null;
  let distance = reach;
  for (const station of STATIONS) {
    const d = Math.hypot(station.x - x, station.z - z);
    if (d <= distance) { best = station; distance = d; }
  }
  return best;
}

export const clampToRoom = (x: number, z: number) => ({
  x: Math.max(-ROOM.halfWidth + 0.5, Math.min(ROOM.halfWidth - 0.5, x)),
  z: Math.max(-ROOM.halfDepth + 0.5, Math.min(ROOM.halfDepth - 0.5, z)),
});

/** Where to stand to use a station: just in front of it, towards the middle of the room. */
export function standingPoint(station: Station) {
  const length = Math.hypot(station.x, station.z) || 1;
  return { x: station.x - (station.x / length) * 1.2, z: station.z - (station.z / length) * 1.2 };
}

export type Obstacle = { x: number; z: number; r: number };

/** Furniture and plants: walkers are pushed to the edge of these circles. */
export const OBSTACLES: readonly Obstacle[] = [
  ...STATIONS.map((station) => ({ x: station.x, z: station.z, r: 0.95 })),
  { x: -7.2, z: 5, r: 0.55 }, { x: 7.2, z: 5, r: 0.55 }, { x: -7.2, z: -1, r: 0.55 }, { x: 7.2, z: -1, r: 0.55 },
];

/** Moves a point out of every circle it overlaps, so a walker slides around things instead of through them. */
export function pushOut(x: number, z: number, obstacles: readonly Obstacle[]) {
  let px = x;
  let pz = z;
  for (const item of obstacles) {
    const dx = px - item.x;
    const dz = pz - item.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= item.r) continue;
    const scale = item.r / (distance || 1);
    px = item.x + (distance ? dx * scale : item.r);
    pz = item.z + dz * scale;
  }
  return clampToRoom(px, pz);
}
