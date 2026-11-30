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

/** A round thing (plant, person) or a box (furniture, door frame) turned by `rot` around the vertical axis. */
export type Obstacle = { x: number; z: number; r: number } | { x: number; z: number; hw: number; hd: number; rot: number };

/** How a corner's furniture is turned: it faces the middle of the room (same rule as the 3D model). */
export const stationTurn = (station: Station) => (station.z < 0 ? Math.atan2(-station.x, 6) : Math.atan2(-station.x, -station.z));

// footprint of each kind of furniture, in its own frame (half width, half depth, forward offset)
const FOOTPRINT: Record<string, { hw: number; hd: number; forward: number }> = {
  learn: { hw: 0.92, hd: 0.24, forward: 0.05 },
  class: { hw: 1.12, hd: 0.12, forward: 0 },
  team: { hw: 1.12, hd: 0.12, forward: 0 },
  game: { hw: 0.52, hd: 0.4, forward: 0.08 },
};

/** The two walk-in doorways stand beside their corners. */
export const doorSpot = (station: Station) => ({ x: station.x + (station.x > 0 ? -1.55 : 1.55), z: station.z - 0.35 });

/** Furniture, door frames and plants: solid, like blocks. Walkers slide along their sides. */
export const OBSTACLES: readonly Obstacle[] = [
  ...STATIONS.map((station) => {
    const size = FOOTPRINT[station.key] ?? { hw: 0.87, hd: 0.47, forward: 0 };
    const rot = stationTurn(station);
    return { x: station.x + Math.sin(rot) * size.forward, z: station.z + Math.cos(rot) * size.forward, hw: size.hw, hd: size.hd, rot };
  }),
  ...STATIONS.filter((station) => station.key === "game" || station.key === "companion").map((station) => ({ ...doorSpot(station), hw: 0.72, hd: 0.12, rot: 0 })),
  { x: -7.2, z: 5, r: 0.4 }, { x: 7.2, z: 5, r: 0.4 }, { x: -7.2, z: -1, r: 0.4 }, { x: 7.2, z: -1, r: 0.4 },
];

/**
 * Moves a walker of radius `pad` out of everything it overlaps, so it slides around things instead of through them.
 * Circles push along the line between centres; boxes push out through the nearest side.
 */
export function pushOut(x: number, z: number, obstacles: readonly Obstacle[], pad = 0.3) {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const item of obstacles) {
      const dx = px - item.x;
      const dz = pz - item.z;
      if ("r" in item) {
        const reach = item.r + pad;
        const distance = Math.hypot(dx, dz);
        if (distance >= reach) continue;
        const scale = reach / (distance || 1);
        px = item.x + (distance ? dx * scale : reach);
        pz = item.z + dz * scale;
        continue;
      }
      const cos = Math.cos(item.rot);
      const sin = Math.sin(item.rot);
      let lx = dx * cos - dz * sin;
      let lz = dx * sin + dz * cos;
      const ex = item.hw + pad - Math.abs(lx);
      const ez = item.hd + pad - Math.abs(lz);
      if (ex <= 0 || ez <= 0) continue;
      if (ex < ez) lx = Math.sign(lx || 1) * (item.hw + pad);
      else lz = Math.sign(lz || 1) * (item.hd + pad);
      px = item.x + lx * cos + lz * sin;
      pz = item.z - lx * sin + lz * cos;
    }
  }
  return clampToRoom(px, pz);
}
