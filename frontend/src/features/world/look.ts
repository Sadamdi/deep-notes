// Shared look of the 3D rooms: tone mapping, contact shadows (GTAO), a soft glow on bright things,
// painted wood and walls, rounded furniture, window light, wall decor and drifting bubbles.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Desktop-class screens get ambient occlusion and glow; phones and "reduce motion" keep the plain renderer. */
export function highQuality() {
  const forced = typeof localStorage === "undefined" ? null : localStorage.getItem("deep-notes:quality");
  if (forced === "high" || forced === "low") return forced === "high";
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return window.innerWidth >= 900 && !calm && (navigator.hardwareConcurrency ?? 4) >= 4;
}

export const prefersCalm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One tone map for the whole frame: Neutral keeps the brand colours true while taming bright sun patches. */
export function tune(renderer: THREE.WebGLRenderer) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

/** Soft sky behind the room instead of a flat colour. */
export function backdrop() {
  return painted(16, 512, (context) => {
    const sky = context.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#f3e9d8");
    sky.addColorStop(0.55, "#eef3ec");
    sky.addColorStop(1, "#f6f4ee");
    context.fillStyle = sky;
    context.fillRect(0, 0, 16, 512);
  });
}

export type Pipeline = { render: () => void; setSize: (width: number, height: number) => void; dispose: () => void };

/**
 * Scene → contact AO at half resolution (indirect only) → glow above a high threshold → tone map once.
 * It watches its own frame time: on a weak GPU it drops AO, then the glow, so walking stays smooth.
 */
export function pipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, high = highQuality()): Pipeline {
  if (!high) return { render: () => renderer.render(scene, camera), setSize: () => undefined, dispose: () => undefined };
  const forced = typeof localStorage !== "undefined" && localStorage.getItem("deep-notes:quality") === "high";
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x || 1, size.y || 1, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // radius and thickness in metres, sized to chair legs and table edges, not to the whole room
  const ao = new GTAOPass(scene, camera, size.x || 1, size.y || 1);
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 0.9, distanceFallOff: 1, scale: 1, samples: 8 });
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  // only windows, lamps and screens are bright enough to glow
  const glow = new UnrealBloomPass(new THREE.Vector2(size.x || 1, size.y || 1), 0.32, 0.55, 1.35);
  composer.addPass(glow);
  composer.addPass(new OutputPass());
  const halfAo = (width: number, height: number) => ao.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
  halfAo(size.x, size.y);
  let level = 2;
  let frames = 0;
  let spent = 0;
  let previous = 0;
  return {
    render: () => {
      if (level === 0) { renderer.render(scene, camera); return; }
      composer.render();
      // the gap between frames includes the GPU (rendering itself is asynchronous); long pauses (hidden tab,
      // a covering screen) are not counted. A forced "high" (used for recording) never steps down.
      const now = performance.now();
      const gap = previous ? now - previous : 0;
      previous = now;
      if (forced || gap <= 0 || gap > 100) return;
      frames += 1;
      if (frames <= 15) return;
      spent += gap;
      if (frames === 45) {
        const average = spent / 30;
        // below about 50 frames a second the AO goes, below about 36 the glow goes too
        if (average > 20 && level === 2) { level = 1; ao.enabled = false; }
        else if (average > 28) { level = 0; glow.enabled = false; }
        frames = 15;
        spent = 0;
      }
    },
    setSize: (width, height) => {
      composer.setSize(width, height);
      const pixels = renderer.getPixelRatio();
      halfAo(width * pixels, height * pixels);
    },
    dispose: () => { composer.dispose(); target.dispose(); ao.dispose(); glow.dispose(); },
  };
}

function painted(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); }
  return map;
}

// seeded, so the room looks the same on every visit
function random(seed: number) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646; };
}

/** Warm oak planks with staggered joints and a little colour variation per board. */
export function woodFloor(width: number, depth: number) {
  const next = random(7);
  const map = painted(1024, 1024, (context) => {
    const rows = 8;
    const rowHeight = 1024 / rows;
    for (let row = 0; row < rows; row += 1) {
      let x = -next() * 300;
      while (x < 1024) {
        const length = 260 + next() * 240;
        const tone = 0.9 + next() * 0.14;
        context.fillStyle = `rgb(${Math.round(222 * tone)},${Math.round(184 * tone)},${Math.round(132 * tone)})`;
        context.fillRect(x, row * rowHeight, length, rowHeight);
        context.strokeStyle = "rgba(120,80,40,0.10)";
        for (let grain = 0; grain < 6; grain += 1) {
          const y = row * rowHeight + 8 + next() * (rowHeight - 16);
          context.beginPath();
          context.moveTo(x, y);
          context.bezierCurveTo(x + length * 0.3, y + (next() - 0.5) * 8, x + length * 0.7, y + (next() - 0.5) * 8, x + length, y);
          context.stroke();
        }
        context.fillStyle = "rgba(95,60,30,0.35)";
        context.fillRect(x, row * rowHeight, 3, rowHeight);
        x += length;
      }
      context.fillStyle = "rgba(95,60,30,0.3)";
      context.fillRect(0, row * rowHeight, 1024, 3);
    }
  }, [width / 4, depth / 4]);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0 });
}

/** Mint wall paint with a soft vertical wash, so large walls do not read as flat plastic. */
export function wallPaint(color = "#bfe6dc") {
  const map = painted(256, 256, (context) => {
    const wash = context.createLinearGradient(0, 0, 0, 256);
    wash.addColorStop(0, color);
    wash.addColorStop(1, "#a9d8cb");
    context.fillStyle = wash;
    context.fillRect(0, 0, 256, 256);
    const next = random(3);
    for (let i = 0; i < 900; i += 1) {
      context.fillStyle = `rgba(255,255,255,${next() * 0.05})`;
      context.fillRect(next() * 256, next() * 256, 2, 2);
    }
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
}

const roundedCache = new Map<string, THREE.MeshStandardMaterial>();
export function satin(color: number, roughness = 0.55) {
  const key = `${color}:${roughness}`;
  let found = roundedCache.get(key);
  if (!found) roundedCache.set(key, (found = new THREE.MeshStandardMaterial({ color, roughness })));
  return found;
}

/** A box with softly rounded edges: catches a highlight on every edge, like real furniture. */
export function rounded(w: number, h: number, d: number, color: number, x: number, y: number, z: number, radius = 0.04) {
  const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.max(0.002, r)), satin(color));
  mesh.position.set(x, y, z);
  return mesh;
}

function poster(title: string, lines: string[], background: string, ink: string) {
  return painted(512, 680, (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, 512, 680);
    context.fillStyle = ink;
    context.font = "bold 54px Prompt, Manrope, sans-serif";
    context.fillText(title, 40, 110);
    context.font = "500 32px Manrope, sans-serif";
    lines.forEach((line, index) => context.fillText(line, 40, 200 + index * 62));
    context.fillStyle = "rgba(255,255,255,0.35)";
    context.beginPath();
    context.arc(420, 590, 70, 0, Math.PI * 2);
    context.fill();
  });
}

function skyWindow() {
  return painted(256, 384, (context) => {
    const sky = context.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, "#7fd3f7");
    sky.addColorStop(0.7, "#d9f4ff");
    sky.addColorStop(1, "#bfe9c9");
    context.fillStyle = sky;
    context.fillRect(0, 0, 256, 384);
    context.fillStyle = "rgba(255,255,255,0.85)";
    for (const [x, y, r] of [[60, 90, 26], [92, 82, 34], [128, 96, 24], [190, 150, 20], [214, 144, 28]] as const) { context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill(); }
    context.fillStyle = "#6fae7a";
    context.beginPath();
    context.moveTo(0, 384);
    context.bezierCurveTo(60, 300, 140, 340, 256, 290);
    context.lineTo(256, 384);
    context.fill();
  });
}

function softPatch() {
  return painted(128, 128, (context) => {
    const glow = context.createRadialGradient(64, 64, 8, 64, 64, 62);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 128, 128);
  });
}

export type Decor = { update: (time: number) => void };

/**
 * Windows with daylight and soft light shafts, posters, a ticking wall clock and bunting on the back wall.
 * `wall` is the inner face of the back wall (z) and `span` its half width.
 */
export function decorate(scene: THREE.Object3D, wall: number, span: number, height = 2.4): Decor {
  const group = new THREE.Group();
  const sky = skyWindow();
  const glass = new THREE.MeshStandardMaterial({ map: sky, emissive: 0xffffff, emissiveMap: sky, emissiveIntensity: 1.6, roughness: 0.2 });
  const beam = new THREE.MeshBasicMaterial({ map: softPatch(), color: 0xfff1c9, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const x of [-span * 0.42, span * 0.42]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.25), glass);
    pane.position.set(x, height * 0.62, wall + 0.02);
    group.add(pane);
    group.add(rounded(1.46, 0.08, 0.1, 0xf7f3ea, x, height * 0.62 + 0.66, wall + 0.04), rounded(1.46, 0.1, 0.16, 0xf7f3ea, x, height * 0.62 - 0.66, wall + 0.06));
    group.add(rounded(0.08, 1.36, 0.1, 0xf7f3ea, x - 0.69, height * 0.62, wall + 0.04), rounded(0.08, 1.36, 0.1, 0xf7f3ea, x + 0.69, height * 0.62, wall + 0.04), rounded(0.05, 1.25, 0.06, 0xf7f3ea, x, height * 0.62, wall + 0.04));
    // the patch of daylight the window throws on the floor (a decal, so ambient occlusion ignores it)
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), beam);
    patch.rotation.set(-Math.PI / 2, 0, 0.25);
    patch.position.set(x + 0.5, 0.012, wall + 1.9);
    group.add(patch);
  }
  const posters = [
    poster("Cek sumber", ["Setiap jawaban", "punya halaman."], "#25b7a7", "#ffffff"),
    poster("OSI 7", ["Aplikasi", "Transport", "Jaringan"], "#ffd166", "#163b4a"),
    poster("Belajar", ["bareng Bubi", "setiap hari"], "#a796f2", "#ffffff"),
  ];
  posters.forEach((map, index) => {
    const x = [-span * 0.78, -span * 0.08, span * 0.72][index]!;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.74), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
    sheet.position.set(x, height * 0.7, wall + 0.015);
    sheet.rotation.z = (index - 1) * 0.04;
    group.add(sheet);
  });
  // bunting along the top of the wall
  const flags = [0x25b7a7, 0xffd166, 0xff7466, 0xa796f2];
  for (let i = 0; i < 22; i += 1) {
    const x = -span + 0.4 + i * ((span * 2 - 0.8) / 21);
    const sag = Math.sin((i / 21) * Math.PI) * 0.18;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), satin(flags[i % 4]!, 0.7));
    flag.rotation.set(Math.PI, Math.PI / 6, 0);
    flag.scale.z = 0.18;
    flag.position.set(x, height - 0.14 - sag, wall + 0.06);
    group.add(flag);
  }
  // a clock that shows the real time
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 40), satin(0xffffff, 0.4));
  face.rotation.x = Math.PI / 2;
  const clockAt = new THREE.Vector3(span * 0.22, height * 0.82, wall + 0.05);
  face.position.copy(clockAt);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 40), satin(0x163b4a, 0.4));
  rim.position.copy(clockAt);
  const hand = (length: number, width: number) => {
    const pivot = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.02), satin(0x163b4a));
    bar.position.y = length / 2;
    pivot.add(bar);
    pivot.position.copy(clockAt).setZ(clockAt.z + 0.05);
    group.add(pivot);
    return pivot;
  };
  const hours = hand(0.15, 0.035);
  const minutes = hand(0.22, 0.025);
  group.add(face, rim);
  scene.add(group);
  return {
    update: () => {
      const now = new Date();
      minutes.rotation.z = -(now.getMinutes() + now.getSeconds() / 60) / 60 * Math.PI * 2;
      hours.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2;
    },
  };
}

/** A potted plant made of several leaf clusters instead of one ball. */
export function plant(x: number, z: number, seed = 1) {
  const group = new THREE.Group();
  const next = random(seed * 31 + 5);
  group.add(rounded(0.5, 0.48, 0.5, 0xc46a4f, 0, 0.24, 0, 0.08), rounded(0.56, 0.08, 0.56, 0xa9553e, 0, 0.5, 0, 0.03));
  const greens = [0x4f9d69, 0x5fb27a, 0x3f8a5c];
  for (let i = 0; i < 6; i += 1) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + next() * 0.12, 1), satin(greens[i % 3]!, 0.75));
    const angle = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(angle) * 0.2, 0.78 + next() * 0.45, Math.sin(angle) * 0.2);
    leaf.scale.set(1, 1.25, 1);
    group.add(leaf);
  }
  group.position.set(x, 0, z);
  return group;
}

export type Bubbles = { points: THREE.Points; update: (delta: number, time: number) => void; dispose: () => void };

/** Slow bubbles that rise through the room, the Deep Notes ocean motif. Seeded and frame-rate independent. */
export function bubbles(count: number, halfWidth: number, halfDepth: number, top = 3.2): Bubbles {
  const next = random(11);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions.set([(next() * 2 - 1) * halfWidth, next() * top, (next() * 2 - 1) * halfDepth], i * 3);
    speeds[i] = 0.12 + next() * 0.22;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const sprite = painted(64, 64, (context) => {
    const glow = context.createRadialGradient(26, 24, 2, 32, 32, 30);
    glow.addColorStop(0, "rgba(255,255,255,0.95)");
    glow.addColorStop(0.35, "rgba(200,245,240,0.25)");
    glow.addColorStop(0.85, "rgba(160,225,235,0.35)");
    glow.addColorStop(1, "rgba(160,225,235,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(32, 32, 30, 0, Math.PI * 2);
    context.fill();
  });
  const material = new THREE.PointsMaterial({ map: sprite, size: 0.16, transparent: true, depthWrite: false, opacity: 0.45, sizeAttenuation: true });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update: (delta, time) => {
      for (let i = 0; i < count; i += 1) {
        const y = positions[i * 3 + 1]! + speeds[i]! * delta;
        positions[i * 3 + 1] = y > top ? 0.1 : y;
        positions[i * 3] = positions[i * 3]! + Math.sin(time * 0.8 + i) * 0.04 * delta;
      }
      geometry.attributes.position!.needsUpdate = true;
    },
    dispose: () => { geometry.dispose(); material.dispose(); sprite.dispose(); },
  };
}
