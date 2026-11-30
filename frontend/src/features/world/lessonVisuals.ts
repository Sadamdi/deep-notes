// Draws the visual tool the AI picked for a lesson step as a small animated 3D scene (about 2.2 x 1.6 units,
// facing +z). The class puts it on the board, or above the round table when studying with a friend.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Visual } from "@deep-notes/shared";

export type VisualScene = { group: THREE.Group; update: (seconds: number) => void; dispose: () => void };

const PALETTE = ["#25b7a7", "#a796f2", "#ffd166", "#ff7466", "#4a90d9", "#7ab55c"];
const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return 1 - (1 - c) ** 3; };
const pop = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c === 0 ? 0.001 : 1 + 2.7 * (c - 1) ** 3 + 1.7 * (c - 1) ** 2; };

/** Fits the label into at most two lines, shrinking the font when needed. */
function labelTexture(text: string, width: number, height: number, background: string, ink: string) {
  const scale = 360;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = Math.round(canvas.height * 0.36);
    let lines: string[] = [];
    for (; size > 12; size -= 2) {
      context.font = `800 ${size}px system-ui, sans-serif`;
      lines = [];
      let row = "";
      for (const word of text.split(/\s+/)) {
        const trial = row ? `${row} ${word}` : word;
        if (context.measureText(trial).width > canvas.width * 0.88 && row) { lines.push(row); row = word; } else row = trial;
      }
      lines.push(row);
      if (lines.length <= 2 && lines.every((line) => context.measureText(line).width <= canvas.width * 0.9) && lines.length * size * 1.15 <= canvas.height * 0.9) break;
    }
    lines.slice(0, 2).forEach((line, index) => context.fillText(line, canvas.width / 2, canvas.height / 2 + (index - (Math.min(lines.length, 2) - 1) / 2) * size * 1.15));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** A rounded tile with a printed label on its front. */
function tile(text: string, width: number, height: number, color: string, ink = "#ffffff") {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(width, height, 0.08, 3, Math.min(0.05, height * 0.2)), new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
  body.castShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.92, height * 0.84), new THREE.MeshBasicMaterial({ map: labelTexture(text, width * 0.92, height * 0.84, color, ink), toneMapped: false }));
  face.position.z = 0.042;
  group.add(body, face);
  return group;
}

function link(color = 0xfff1c9) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), new THREE.MeshStandardMaterial({ color, emissive: 0xffd166, emissiveIntensity: 0.5 }));
  mesh.visible = false;
  return mesh;
}

/** Stretches a link between two points, grown by `amount` (0..1) from `from`. */
function stretch(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, amount: number) {
  const end = from.clone().lerp(to, Math.min(1, Math.max(0, amount)));
  mesh.visible = amount > 0.01;
  mesh.position.copy(from).add(end).multiplyScalar(0.5);
  mesh.scale.set(1, Math.max(0.001, from.distanceTo(end)), 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(from).normalize());
}

function arrowHead(color = 0xfff1c9) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 12), new THREE.MeshStandardMaterial({ color, emissive: 0xffd166, emissiveIntensity: 0.5 }));
  mesh.visible = false;
  return mesh;
}

const packetMaterial = () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7ff5d8, emissiveIntensity: 2.2 });

export function buildVisual(visual: Visual): VisualScene {
  const group = new THREE.Group();
  const updates: ((t: number) => void)[] = [];
  const items = visual.items.filter(Boolean).slice(0, 6);

  // the title floats above every visual except a keyword, whose title is the visual
  if (visual.kind !== "keyword") {
    const title = tile(visual.title, 1.9, 0.26, "#163b4a", "#7ff5d8");
    title.position.set(0, 0.86, 0);
    group.add(title);
    updates.push((t) => { title.scale.setScalar(pop(t / 0.4)); });
  }

  const appear = (object: THREE.Object3D, at: number, home: THREE.Vector3, rise = 0.25) => {
    object.position.copy(home);
    group.add(object);
    updates.push((t) => {
      const k = (t - at) / 0.45;
      object.visible = k > 0;
      object.scale.setScalar(pop(k));
      object.position.y = home.y - (1 - ease(k)) * rise + Math.sin(t * 1.6 + home.x * 3) * 0.015;
    });
  };

  if (visual.kind === "keyword" || items.length === 0) {
    const card = tile(visual.title, 1.7, 0.62, PALETTE[0]!);
    group.add(card);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.012, 8, 80), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7ff5d8, emissiveIntensity: 1.4 }));
    ring.rotation.x = Math.PI / 2.3;
    group.add(ring);
    updates.push((t) => {
      card.rotation.y = (1 - ease(t / 0.8)) * Math.PI * 1.5;
      card.scale.setScalar(pop(t / 0.7));
      ring.rotation.z = t * 0.8;
      ring.scale.setScalar(ease((t - 0.3) / 0.6));
    });
  } else if (visual.kind === "steps") {
    const top = items.length > 3 ? Math.ceil(items.length / 2) : items.length;
    const width = Math.min(0.66, 2.1 / top - 0.12);
    const spots = items.map((_, index) => {
      const row = index < top ? 0 : 1;
      const column = row ? index - top : index;
      const count = row ? items.length - top : top;
      // the second row runs back, like a snake, so the arrows never cross
      const x = (column - (count - 1) / 2) * (width + 0.14) * (row ? -1 : 1);
      return new THREE.Vector3(x, items.length > 3 ? (row ? -0.38 : 0.22) : 0, 0);
    });
    items.forEach((item, index) => {
      const card = tile(`${index + 1}. ${item}`, width, 0.42, PALETTE[index % PALETTE.length]!);
      appear(card, 0.3 + index * 0.45, spots[index]!);
      if (index === 0) return;
      const line = link();
      const head = arrowHead();
      group.add(line, head);
      const from = spots[index - 1]!.clone();
      const to = spots[index]!.clone();
      const direction = to.clone().sub(from).normalize();
      const start = from.clone().addScaledVector(direction, Math.abs(direction.x) > 0.5 ? width / 2 + 0.02 : 0.23);
      const end = to.clone().addScaledVector(direction, -(Math.abs(direction.x) > 0.5 ? width / 2 + 0.08 : 0.29));
      updates.push((t) => {
        const grow = (t - 0.3 - index * 0.45 + 0.2) / 0.3;
        stretch(line, start, end, grow);
        head.visible = grow >= 1;
        head.position.copy(end);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      });
    });
  } else if (visual.kind === "compare") {
    const sides = [items[0] ?? "", items[1] ?? ""];
    sides.forEach((side, index) => {
      const x = index ? 0.6 : -0.6;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1, 32), new THREE.MeshStandardMaterial({ color: PALETTE[index ? 3 : 0]!, roughness: 0.4 }));
      const card = tile(side, 0.9, 0.42, PALETTE[index ? 3 : 0]!);
      group.add(pillar, card);
      const height = 0.55;
      updates.push((t) => {
        const rise = ease((t - 0.2 - index * 0.25) / 0.7);
        pillar.scale.set(1, Math.max(0.001, height * rise), 1);
        pillar.position.set(x, -0.75 + (height * rise) / 2, -0.1);
        card.position.set(x, -0.75 + height * rise + 0.28 + Math.sin(t * 1.7 + index) * 0.015, 0);
        card.scale.setScalar(pop((t - 0.5 - index * 0.25) / 0.45));
      });
    });
    const versus = tile("VS", 0.34, 0.34, "#163b4a", "#ffd166");
    group.add(versus);
    updates.push((t) => { versus.position.set(0, -0.05, 0.1); versus.rotation.y = Math.sin(t * 1.4) * 0.35; versus.scale.setScalar(pop((t - 1) / 0.4)); });
    items.slice(2).forEach((extra, index) => {
      const chip = tile(extra, 0.8, 0.2, "#ffffff", "#163b4a");
      appear(chip, 1.2 + index * 0.3, new THREE.Vector3(index % 2 ? 0.6 : -0.6, 0.45 - Math.floor(index / 2) * 0.24, 0.05));
    });
  } else if (visual.kind === "cycle") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.014, 8, 96), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd166, emissiveIntensity: 0.6 }));
    ring.scale.set(0.82, 0.5, 1);
    group.add(ring);
    const spot = (angle: number) => new THREE.Vector3(Math.cos(angle) * 0.82, Math.sin(angle) * 0.5 - 0.1, 0);
    items.forEach((item, index) => {
      const angle = Math.PI / 2 - (index / items.length) * Math.PI * 2;
      appear(tile(item, 0.62, 0.3, PALETTE[index % PALETTE.length]!), 0.25 + index * 0.35, spot(angle).setZ(0.05), 0.12);
    });
    const packet = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), packetMaterial());
    group.add(packet);
    ring.position.y = -0.1;
    updates.push((t) => {
      ring.scale.set(0.82 * ease(t / 0.6), 0.5 * ease(t / 0.6), 1);
      const angle = Math.PI / 2 - t * 1.4;
      packet.position.copy(spot(angle)).setZ(0.03);
      packet.visible = t > 0.6 + items.length * 0.35;
    });
  } else if (visual.kind === "tree") {
    const parent = tile(items[0]!, 0.9, 0.34, PALETTE[0]!);
    const root = new THREE.Vector3(0, 0.38, 0);
    appear(parent, 0.2, root);
    const children = items.slice(1);
    const width = Math.min(0.62, 2.1 / Math.max(1, children.length) - 0.1);
    children.forEach((child, index) => {
      const home = new THREE.Vector3((index - (children.length - 1) / 2) * (width + 0.1), -0.42, 0);
      appear(tile(child, width, 0.32, PALETTE[(index + 1) % PALETTE.length]!), 0.8 + index * 0.3, home);
      const branch = link();
      group.add(branch);
      updates.push((t) => stretch(branch, root.clone().setY(root.y - 0.17), home.clone().setY(home.y + 0.16), (t - 0.55 - index * 0.3) / 0.35));
    });
  } else if (visual.kind === "network") {
    const hub = new THREE.Vector3(0, -0.12, 0);
    appear(tile(items[0]!, 0.7, 0.32, "#163b4a", "#7ff5d8"), 0.2, hub, 0.1);
    const nodes = items.slice(1);
    nodes.forEach((node, index) => {
      const angle = Math.PI / 2 + ((index + 0.5) / Math.max(1, nodes.length)) * Math.PI * 2;
      const home = new THREE.Vector3(Math.cos(angle) * 0.92, -0.12 + Math.sin(angle) * 0.55, 0.02);
      appear(tile(node, 0.52, 0.26, PALETTE[(index + 1) % PALETTE.length]!), 0.6 + index * 0.25, home, 0.1);
      const spoke = link(0xbcebdc);
      const packet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), packetMaterial());
      group.add(spoke, packet);
      updates.push((t) => {
        stretch(spoke, hub, home, (t - 0.4 - index * 0.25) / 0.3);
        // packets travel from the centre to each device and back
        const k = ((t * 0.7 + index * 0.37) % 2);
        const phase = k < 1 ? k : 2 - k;
        packet.visible = t > 1.2 + nodes.length * 0.25;
        packet.position.copy(hub).lerp(home, phase).setZ(0.04);
      });
    });
  } else {
    // number: counts up when the value is numeric, otherwise pops in
    const raw = items[0] ?? visual.title;
    const match = raw.match(/-?\d+(?:[.,]\d+)?/);
    const target = match ? Number(match[0].replace(",", ".")) : null;
    const card = tile(raw, 1.3, 0.62, PALETTE[2]!, "#163b4a");
    group.add(card);
    const face = card.children[1] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    let shown = "";
    updates.push((t) => {
      card.scale.setScalar(pop(t / 0.5));
      if (target === null || !match) return;
      const value = target * ease((t - 0.2) / 1.2);
      const decimals = match[0].includes(".") || match[0].includes(",") ? 1 : 0;
      const text = raw.replace(match[0], value.toFixed(decimals));
      if (text === shown) return;
      shown = text;
      face.material.map?.dispose();
      face.material.map = labelTexture(text, 1.2, 0.52, PALETTE[2]!, "#163b4a");
      face.material.needsUpdate = true;
    });
  }

  return {
    group,
    update: (seconds) => updates.forEach((step) => step(seconds)),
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
