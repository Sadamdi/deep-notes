// Bubi as a small procedural Three.js character. Runs entirely in the browser; no model files, no server work.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Animation, Emotion } from "@deep-notes/shared";
import { GESTURE_SECONDS, IDLE_ACTIONS, poseFor, REST, type Pose } from "./bubiPose";

const SKIN = 0xbcebda;
const LIMB = 0xa9e2cf;
const SHOE = 0xcc4e44;

const faces: Record<Emotion, { brow: number; lift: number; eye: number; smile: number }> = {
  idle: { brow: 0, lift: 0, eye: 1, smile: 0.35 },
  senang: { brow: 0.12, lift: 0.04, eye: 0.82, smile: 1 },
  sedih: { brow: 0.42, lift: 0.01, eye: 0.7, smile: -0.8 },
  marah: { brow: -0.45, lift: -0.05, eye: 0.68, smile: -0.5 },
  antusias: { brow: 0.1, lift: 0.1, eye: 1.18, smile: 0.9 },
  semangat: { brow: -0.2, lift: 0.04, eye: 1.05, smile: 0.8 },
};

type Rig = ReturnType<typeof buildBubi>;

// proportions read from the 2D mascot (public/assets/bubi-idle.svg): bell 1 : legs 0.41 : gap 0.13 : shoe 0.16
const BELL_TOP = 1;
const HEM = -0.4;
const SCALLOP = 0.15;
const HIP = -0.36;
const LEG = 0.8;
const GAP = 0.18;
const SHOE_H = 0.24;
// the whole figure is scaled so the shoes still stand on y = -1.2 and the bell top stays at y = 1, like before
const FEET = HIP - LEG - GAP - SHOE_H;
const FIT = 2.2 / (BELL_TOP - FEET);
const FACE_Y = 0.12;

type FaceState = { open: number; gazeX: number; gazeY: number; brow: number; lift: number; talk: number; cheeks: number };

/** The face drawn from the 2D design: almond eyes with a flat lower edge, teal iris under a curved lid, thick brows, a small beak. */
function faceTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // the canvas covers x and y in [-1.1, 1.1] around (0, FACE_Y), in bell units
  const unit = 1024 / 2.2;
  const px = (x: number) => 512 + x * unit;
  const py = (y: number) => 512 - (y - FACE_Y) * unit;
  let drawn = "";
  const draw = (state: FaceState) => {
    const key = Object.values(state).map((value) => value.toFixed(2)).join(",");
    if (key === drawn) return;
    drawn = key;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 1024, 1024);
    for (const side of [-1, 1]) {
      const cx = side * 0.42;
      const bottom = -0.06;
      const half = 0.29;
      const height = 0.42 * Math.max(0.04, state.open);
      // eye white: flat lower edge, arched top; the top comes down when Bubi blinks
      const white = new Path2D();
      white.moveTo(px(cx - half), py(bottom));
      white.bezierCurveTo(px(cx - half), py(bottom + height * 1.05), px(cx + half), py(bottom + height * 1.05), px(cx + half), py(bottom));
      white.closePath();
      c.fillStyle = "#ffffff";
      c.fill(white);
      if (state.open > 0.12) {
        c.save();
        c.clip(white);
        // the iris sits low and towards the beak, like the drawing; the gaze moves it a little
        const ix = cx - side * 0.07 + state.gazeX * 0.07;
        const iy = bottom + 0.02 - state.gazeY * 0.04;
        c.fillStyle = "#25b8a8";
        c.beginPath();
        c.ellipse(px(ix), py(iy), 0.2 * unit, 0.27 * unit, 0, 0, Math.PI * 2);
        c.fill();
        // the upper lid cuts a soft curve into the iris
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.ellipse(px(ix), py(bottom + height * 1.02), 0.25 * unit, Math.max(0.02, height * 0.3) * unit, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      } else {
        // closed: a teal lash line
        c.strokeStyle = "#25b8a8";
        c.lineWidth = 0.03 * unit;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(px(cx - half * 0.8), py(bottom + 0.02));
        c.quadraticCurveTo(px(cx), py(bottom - 0.05), px(cx + half * 0.8), py(bottom + 0.02));
        c.stroke();
      }
      // brow: a thick teal arc, tilted by the mood
      c.save();
      c.translate(px(cx), py(0.43 + state.lift));
      c.rotate(-side * state.brow * 0.9);
      c.strokeStyle = "#25b8a8";
      c.lineCap = "round";
      c.lineWidth = 0.055 * unit;
      c.beginPath();
      c.moveTo(-0.19 * unit, 0.03 * unit);
      c.quadraticCurveTo(0, -0.07 * unit, 0.19 * unit, 0.03 * unit);
      c.stroke();
      c.restore();
      if (state.cheeks > 0.05) {
        c.fillStyle = `rgba(242, 160, 160, ${0.45 * Math.min(1, state.cheeks)})`;
        c.beginPath();
        c.ellipse(px(cx + side * 0.05), py(-0.15), 0.13 * unit, 0.05 * unit, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    // beak: a small yellow dome
    c.fillStyle = "#fdf0a2";
    c.beginPath();
    c.moveTo(px(-0.09), py(-0.17));
    c.quadraticCurveTo(px(0), py(-0.07), px(0.09), py(-0.17));
    c.closePath();
    c.fill();
    if (state.talk > 0.05) {
      c.fillStyle = "#1a5f5a";
      c.beginPath();
      c.ellipse(px(0), py(-0.27), 0.08 * unit, Math.max(0.01, 0.06 * state.talk) * unit, 0, 0, Math.PI * 2);
      c.fill();
    }
    texture.needsUpdate = true;
  };
  return { texture, draw };
}

/** Bell profile: a round top, then nearly straight sides that flare a little towards the hem. */
function bellProfile() {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i += 1) {
    const a = (i / 14) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a)), 0.12 + Math.cos(a) * (BELL_TOP - 0.12)));
  }
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 6;
    points.push(new THREE.Vector2(1 + t * t * 0.04, 0.12 + (HEM - 0.12) * t));
  }
  // a thin rim at the hem, painted white like the outline in the drawing
  points.push(new THREE.Vector2(1.045, HEM - 0.035));
  points.push(new THREE.Vector2(0.97, HEM - 0.05));
  // lathe faces point outwards when the profile runs from the bottom up
  return points.reverse();
}

export function buildBubi() {
  const mat = (color: number, roughness = 0.38) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const skin = mat(0xffffff, 0.32);
  skin.vertexColors = true;
  skin.side = THREE.DoubleSide;
  const limb = mat(LIMB, 0.42);

  const root = new THREE.Group();
  const figure = new THREE.Group();
  figure.scale.setScalar(FIT);
  figure.position.y = -1.2 - FEET * FIT;
  root.add(figure);
  const body = new THREE.Group();
  const head = new THREE.Group();
  body.add(head);
  figure.add(body);

  // the bell, with eight scallops hanging from its hem
  const dome = new THREE.LatheGeometry(bellProfile(), 64);
  const position = dome.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const skinColor = new THREE.Color(SKIN);
  const rim = new THREE.Color(0xffffff);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const depth = THREE.MathUtils.clamp((0.05 - y) / (0.05 - HEM), 0, 1);
    const scallop = Math.abs(Math.sin(Math.atan2(x, z) * 4));
    position.setY(i, y - depth * depth * SCALLOP * scallop);
    (y < HEM - 0.02 ? rim : skinColor).toArray(colors, i * 3);
  }
  dome.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  dome.computeVertexNormals();
  head.add(new THREE.Mesh(dome, skin));
  // the underside, a shade darker, so nothing shows through from below
  const under = new THREE.Mesh(new THREE.CircleGeometry(0.98, 48), mat(LIMB, 0.6));
  under.rotation.x = Math.PI / 2;
  under.position.y = HEM + 0.02;
  head.add(under);

  // the face lives on a thin shell over the front of the bell
  const face = faceTexture();
  const front = dome.clone().toNonIndexed();
  const fp = front.attributes.position as THREE.BufferAttribute;
  const keep: number[] = [];
  for (let i = 0; i < fp.count; i += 3) {
    if (fp.getZ(i) > 0.15 && fp.getZ(i + 1) > 0.15 && fp.getZ(i + 2) > 0.15 && fp.getY(i) > HEM) {
      for (let k = 0; k < 3; k += 1) keep.push(fp.getX(i + k) * 1.006, fp.getY(i + k), fp.getZ(i + k) * 1.006);
    }
  }
  front.dispose();
  const shell = new THREE.BufferGeometry();
  shell.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
  const uv: number[] = [];
  for (let i = 0; i < keep.length; i += 3) uv.push(0.5 + keep[i]! / 2.2, 0.5 + (keep[i + 1]! - FACE_Y) / 2.2);
  shell.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  shell.computeVertexNormals();
  const faceMesh = new THREE.Mesh(shell, new THREE.MeshStandardMaterial({ map: face.texture, emissive: 0xffffff, emissiveMap: face.texture, emissiveIntensity: 0.28, transparent: true, roughness: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  faceMesh.renderOrder = 1;
  head.add(faceMesh);

  // two glossy streaks at the top right, as in the drawing
  for (const [x, y, size] of [[0.4, 0.84, 1], [0.6, 0.7, 0.45]] as const) {
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const height = (y - 0.12) / (BELL_TOP - 0.12);
    const radius = Math.sqrt(Math.max(0, 1 - height * height));
    shine.position.set(x, y, Math.sqrt(Math.max(0.01, radius * radius - x * x)) + 0.01);
    shine.lookAt(shine.position.clone().multiplyScalar(2));
    shine.rotateZ(-0.45);
    shine.scale.set(1.7 * size, 0.5 * size, 0.25);
    head.add(shine);
  }

  // these carry the expression; the face texture reads them every frame
  const eyes = [-1, 1].map(() => new THREE.Group());
  const pupils = [-1, 1].map(() => new THREE.Group());
  const brows = [-1, 1].map(() => new THREE.Mesh());
  const smile = new THREE.Mesh();
  const mouth = new THREE.Mesh();
  mouth.visible = false;

  // thin tentacle arms from under the bell, no hands
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.9, HEM - 0.02, 0.06);
    // long and thin like the drawing, reaching about halfway down the legs
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.4, 6, 12), limb);
    upper.position.y = -0.22;
    const elbow = new THREE.Group();
    elbow.position.y = -0.44;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.36, 6, 12), limb);
    fore.position.y = -0.2;
    elbow.add(fore);
    shoulder.add(upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow, side };
  });

  // straight legs, white socks and red shoes
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.22, HIP, 0);
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.24, LEG, 0.2, 3, 0.07), limb);
    leg.position.y = -LEG / 2;
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.1, LEG * 0.86, 0.02, 2, 0.01), mat(SKIN, 0.4));
    stripe.position.set(0.02 * side, -LEG / 2 - 0.02, 0.1);
    const shoe = new THREE.Group();
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(SHOE, 0.45));
    toe.scale.set(1.35, SHOE_H / 0.2, 1.05);
    toe.position.x = side * 0.1;
    const heel = new THREE.Mesh(new RoundedBoxGeometry(0.2, SHOE_H, 0.34, 2, 0.04), mat(SHOE, 0.45));
    heel.position.set(-side * 0.04, SHOE_H / 2, 0);
    shoe.add(toe, heel);
    shoe.position.y = -LEG - GAP - SHOE_H;
    // white socks between leg and shoe, as in the drawing
    const sock = new THREE.Mesh(new RoundedBoxGeometry(0.22, GAP + 0.08, 0.19, 2, 0.05), mat(0xffffff, 0.5));
    sock.position.y = -LEG - GAP / 2;
    hip.add(leg, stripe, sock, shoe);
    figure.add(hip);
    return hip;
  });

  // a few short jellyfish tentacles under the bell, between the arms and the legs (the designer asked for a little more)
  const tentacleSkin = mat(SKIN, 0.35);
  const tentacles = [
    { angle: 0.78, length: 0.62 }, { angle: -0.78, length: 0.62 },
    { angle: 2.2, length: 0.7 }, { angle: -2.2, length: 0.7 },
    { angle: Math.PI, length: 0.64 },
  ].map(({ angle, length }, index) => {
    const root = new THREE.Group();
    root.position.set(Math.sin(angle) * 0.78, HEM + 0.02, Math.cos(angle) * 0.78);
    root.rotation.y = angle;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, length * 0.45, 4, 10), tentacleSkin);
    upper.position.y = -length * 0.25;
    const joint = new THREE.Group();
    joint.position.y = -length * 0.5;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, length * 0.4, 4, 10), tentacleSkin);
    lower.position.y = -length * 0.22;
    joint.add(lower);
    root.add(upper, joint);
    body.add(root);
    return { root, joint, phase: index * 1.3 };
  });

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), new THREE.MeshBasicMaterial({ color: 0x143c49, transparent: true, opacity: 0.12, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.2;
  root.add(shadow);

  const hem = Float32Array.from(position.array);
  return { root, body, head, eyes, pupils, brows, smile, mouth, arms, legs, tentacles, shadow, dome, hem, angles: null as Float32Array | null, frames: 0, face, autoBlink: true, cheeks: 0 };
}

// the scalloped hem trails behind the body like jelly; the face is repainted from the expression objects
export function wobble(rig: Rig, time: number, energy: number) {
  const position = rig.dome.attributes.position as THREE.BufferAttribute;
  rig.angles ??= Float32Array.from({ length: position.count }, (_, i) => Math.atan2(rig.hem[i * 3]!, rig.hem[i * 3 + 2]!) * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = rig.hem[i * 3]!;
    const y = rig.hem[i * 3 + 1]!;
    const z = rig.hem[i * 3 + 2]!;
    if (y > -0.1) continue;
    const depth = Math.min(1, (-y - 0.1) / 0.5);
    const wave = Math.sin(time * 6 + rig.angles[i]!) * (0.018 + energy) * depth;
    position.setXYZ(i, x * (1 + wave), y + wave * 0.6, z * (1 + wave));
  }
  position.needsUpdate = true;
  // normals are the costly part; every third frame is indistinguishable
  rig.frames = (rig.frames + 1) % 3;
  if (rig.frames === 0) rig.dome.computeVertexNormals();
  // the rooms do not drive a blink, so there Bubi blinks on its own
  const phase = time % 3.7;
  const blink = rig.autoBlink && phase < 0.16 ? Math.abs(1 - (phase / 0.16) * 2) : 1;
  // tentacles drift like a jellyfish, a bit more when Bubi moves
  rig.tentacles.forEach(({ root, joint, phase }) => {
    root.rotation.x = 0.42 + Math.sin(time * 2.2 + phase) * (0.12 + energy * 2);
    joint.rotation.x = -0.25 + Math.sin(time * 2.2 + phase - 0.8) * (0.22 + energy * 3);
  });
  rig.face.draw({
    open: Math.round(rig.eyes[0]!.scale.y * blink * 20) / 20,
    gazeX: Math.round((rig.pupils[0]!.position.x / 0.055) * 10) / 10,
    gazeY: Math.round((-rig.pupils[0]!.position.y / 0.045) * 10) / 10,
    brow: Math.round(-rig.brows[0]!.rotation.z * 20) / 20,
    lift: Math.round((rig.brows[0]!.position.y === 0 ? 0 : rig.brows[0]!.position.y - 0.4) * 50) / 50,
    talk: rig.mouth.visible ? Math.round(Math.min(1, rig.mouth.scale.y) * 5) / 5 : 0,
    cheeks: rig.cheeks,
  });
}

export function apply(rig: Rig, pose: Pose) {
  rig.body.position.y = pose.lift;
  rig.body.scale.set(1 + (1 - pose.stretch) * 0.5, pose.stretch, 1 + (1 - pose.stretch) * 0.5);
  rig.body.rotation.set(pose.lean, pose.spin, pose.sway);
  rig.head.rotation.set(pose.nod, pose.turn, pose.tilt);
  rig.root.position.x = pose.slide;
  rig.arms[0]!.shoulder.rotation.set(pose.leftForward, 0, -pose.leftRaise);
  rig.arms[1]!.shoulder.rotation.set(pose.rightForward, 0, pose.rightRaise);
  rig.arms.forEach(({ elbow, side }) => { elbow.rotation.z = side * pose.elbow * 0.6; });
  rig.legs[0]!.rotation.set(pose.step, 0, -Math.max(0, pose.step) * 0.5);
  rig.legs[1]!.rotation.set(-pose.step, 0, Math.max(0, -pose.step) * 0.5);
  rig.legs.forEach((leg) => { leg.position.y = HIP + pose.lift * 0.8; });
  rig.shadow.scale.setScalar(Math.max(0.55, 1 - pose.lift * 0.9));
}

type Bubi3DProps = { emotion: Emotion; motion: Animation; playKey?: string | number; speaking?: boolean; onReady?: () => void; onFail?: () => void };

export default function Bubi3D({ emotion, motion, playKey, speaking = false, onReady, onFail }: Bubi3DProps) {
  const host = useRef<HTMLSpanElement>(null);
  // the render loop reads the latest props without rebuilding the WebGL scene
  const live = useRef({ emotion, motion, speaking, startedAt: 0 });
  live.current.emotion = emotion;
  live.current.speaking = speaking;

  useEffect(() => {
    live.current.motion = motion;
    live.current.startedAt = performance.now();
  }, [motion, playKey]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      onFail?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // the same tone map as the 3D rooms, so Bubi looks the same everywhere
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 0.25, 6.4);
    camera.lookAt(0, -0.02, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7fc9b8, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(2.5, 3, 4);
    scene.add(sun);
    const rig = buildBubi();
    // this view drives the blink itself
    rig.autoBlink = false;
    scene.add(rig.root);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    sizes?.observe(element);

    const look = { x: 0, y: 0 };
    const follow = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      look.x = THREE.MathUtils.clamp((event.clientX - (box.left + box.width / 2)) / 420, -1, 1);
      look.y = THREE.MathUtils.clamp((event.clientY - (box.top + box.height / 2)) / 420, -1, 1);
    };
    window.addEventListener("pointermove", follow, { passive: true });

    let visible = true;
    const watcher = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? true; });
    watcher?.observe(element);

    const pose: Pose = { ...REST };
    const speed = Object.fromEntries(Object.keys(REST).map((key) => [key, 0])) as Pose;
    let spontaneous: { clip: Animation; at: number } | null = null;
    let nextAction = performance.now() / 1000 + 1.6;
    let previous: Animation | null = null;
    const glance = { x: 0, y: 0, next: 2 };
    const face = { ...faces[live.current.emotion] };
    const gaze = { x: 0, y: 0 };
    let nextBlink = 1.5;
    let last = performance.now();
    let first = true;

    renderer.setAnimationLoop((now: number) => {
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden) return;
      const time = now / 1000;
      const { motion: clip, startedAt, emotion: mood, speaking: talking } = live.current;
      const since = Math.max(0, (now - startedAt) / 1000);
      const busy = talking || (clip !== "idle" && since <= GESTURE_SECONDS);
      if (busy) { spontaneous = null; nextAction = time + 2; }
      else if (spontaneous && time - spontaneous.at > GESTURE_SECONDS) { spontaneous = null; nextAction = time + 1.2 + Math.random() * 2.5; }
      else if (!spontaneous && time > nextAction) {
        const choices = IDLE_ACTIONS.filter((name) => name !== previous);
        previous = choices[Math.floor(Math.random() * choices.length)]!;
        spontaneous = { clip: previous, at: time };
      }
      const target = spontaneous ? poseFor(spontaneous.clip, time - spontaneous.at, time) : poseFor(clip, since, time);
      // a slightly under-damped spring gives overshoot and settle instead of a robotic glide
      for (const key of Object.keys(pose) as (keyof Pose)[]) {
        if (key === "spin" && target.spin === 0 && pose.spin > Math.PI) pose.spin -= Math.PI * 2;
        speed[key] += ((target[key] - pose[key]) * 130 - speed[key] * 15) * delta;
        pose[key] += speed[key] * delta;
      }
      if (time > glance.next) {
        glance.x = Math.random() * 1.2 - 0.6;
        glance.y = Math.random() * 0.8 - 0.4;
        glance.next = time + 0.9 + Math.random() * 2.2;
      }
      const wanted = faces[mood];
      for (const key of Object.keys(face) as (keyof typeof face)[]) face[key] = THREE.MathUtils.damp(face[key], wanted[key], 8, delta);
      gaze.x = THREE.MathUtils.damp(gaze.x, THREE.MathUtils.clamp(look.x + glance.x * 0.6, -1, 1), 9, delta);
      gaze.y = THREE.MathUtils.damp(gaze.y, THREE.MathUtils.clamp(look.y + glance.y * 0.6, -1, 1), 9, delta);

      apply(rig, pose);
      wobble(rig, time, Math.min(0.07, Math.abs(speed.lift) * 0.12 + Math.abs(speed.sway) * 0.1));
      rig.head.rotation.y += gaze.x * 0.22;
      rig.head.rotation.x += gaze.y * 0.12;

      let blink = 1;
      if (time > nextBlink) {
        const phase = (time - nextBlink) / 0.16;
        if (phase >= 1) nextBlink = time + 1.8 + Math.random() * 3;
        else blink = Math.abs(1 - phase * 2);
      }
      rig.eyes.forEach((eye) => { eye.scale.y = Math.max(0.06, face.eye * blink); });
      rig.pupils.forEach((pupil) => { pupil.position.x = gaze.x * 0.055; pupil.position.y = -gaze.y * 0.045; });
      rig.brows.forEach((brow, index) => {
        brow.rotation.z = (index === 0 ? 1 : -1) * face.brow;
        brow.position.y = 0.4 + face.lift;
      });
      rig.cheeks = Math.max(0, face.smile - 0.6) * 2.2;
      rig.smile.rotation.z = face.smile >= 0 ? Math.PI : 0;
      rig.smile.scale.set(1, Math.max(0.15, Math.abs(face.smile)), 1);
      const open = talking ? 0.35 + Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3)) : 0;
      rig.mouth.visible = talking;
      rig.smile.visible = !talking;
      rig.mouth.scale.set(1, open, 0.5);

      renderer.render(scene, camera);
      if (first) { first = false; onReady?.(); }
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("pointermove", follow);
      sizes?.disconnect();
      watcher?.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose());
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // the scene is built once per mount; later prop changes flow through `live`
  }, []);

  return <span className="block size-full" ref={host} />;
}
