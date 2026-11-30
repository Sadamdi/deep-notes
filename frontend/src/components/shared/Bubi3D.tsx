// Bubi as a small procedural Three.js character. Runs entirely in the browser; no model files, no server work.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Animation, Emotion } from "@deep-notes/shared";
import { GESTURE_SECONDS, IDLE_ACTIONS, poseFor, REST, type Pose } from "./bubiPose";

const SKIN = 0xbcebda;
const LIMB = 0xa9e2cf;
const IRIS = 0x25b8a8;
const SHOE = 0xcc4e44;
const BEAK = 0xfdf0a2;
const INK = 0x1a5f5a;

const faces: Record<Emotion, { brow: number; lift: number; eye: number; smile: number }> = {
  idle: { brow: 0, lift: 0, eye: 1, smile: 0.35 },
  senang: { brow: 0.12, lift: 0.04, eye: 0.82, smile: 1 },
  sedih: { brow: 0.42, lift: 0.01, eye: 0.7, smile: -0.8 },
  marah: { brow: -0.45, lift: -0.05, eye: 0.68, smile: -0.5 },
  antusias: { brow: 0.1, lift: 0.1, eye: 1.18, smile: 0.9 },
  semangat: { brow: -0.2, lift: 0.04, eye: 1.05, smile: 0.8 },
};

type Rig = ReturnType<typeof buildBubi>;

export function buildBubi() {
  const mat = (color: number, roughness = 0.38) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const skin = mat(SKIN, 0.32);
  skin.side = THREE.DoubleSide;
  const limb = mat(LIMB);
  const white = mat(0xffffff, 0.2);
  const iris = mat(IRIS, 0.15);
  const ink = mat(INK, 0.4);

  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  body.add(head);
  root.add(body);

  // dome whose lower edge is scalloped, like the drawn mascot
  const dome = new THREE.SphereGeometry(1, 48, 30, 0, Math.PI * 2, 0, Math.PI * 0.66);
  const position = dome.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (y > -0.05) continue;
    const depth = Math.min(1, (-y - 0.05) / 0.4);
    position.setY(i, y - depth * 0.17 * Math.abs(Math.sin(Math.atan2(x, z) * 5)));
  }
  dome.computeVertexNormals();
  head.add(new THREE.Mesh(dome, skin));

  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  shine.scale.set(1.6, 0.55, 0.3);
  shine.position.set(0.28, 0.66, 0.72);
  shine.rotation.z = -0.5;
  head.add(shine);

  const eyes: THREE.Group[] = [];
  const pupils: THREE.Group[] = [];
  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.37, 0.1, 0.9);
    eye.rotation.y = side * 0.33;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.21, 32, 24), white);
    ball.scale.set(1.05, 0.92, 0.42);
    const pupil = new THREE.Group();
    const color = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 20), iris);
    color.scale.set(1, 1.05, 0.4);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    dot.position.set(0.045, 0.05, 0.06);
    pupil.add(color, dot);
    pupil.position.z = 0.07;
    eye.add(ball, pupil);
    head.add(eye);
    eyes.push(eye);
    pupils.push(pupil);

    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 12, 24, Math.PI * 0.62), mat(IRIS));
    brow.geometry.rotateZ(Math.PI * 0.19);
    brow.geometry.translate(0, -0.14, 0);
    brow.position.set(side * 0.37, 0.4, 0.9);
    brow.rotation.y = side * 0.35;
    head.add(brow);
    brows.push(brow);
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.11, 24), mat(BEAK, 0.5));
  beak.position.set(0, -0.08, 1.0);
  beak.scale.z = 0.6;
  head.add(beak);

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 10, 24, Math.PI), ink);
  smile.position.set(0, -0.2, 0.97);
  head.add(smile);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), ink);
  mouth.position.set(0, -0.25, 0.95);
  head.add(mouth);

  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.9, -0.12, 0.12);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 6, 16), limb);
    upper.position.y = -0.16;
    const elbow = new THREE.Group();
    elbow.position.y = -0.31;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.18, 6, 16), limb);
    fore.position.y = -0.13;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 14), skin);
    hand.position.y = -0.28;
    elbow.add(fore, hand);
    shoulder.add(upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow, side };
  });

  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.28, -0.45, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 16), limb);
    leg.position.set(0, -0.29, 0);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 16), mat(SHOE));
    shoe.scale.set(1.25, 0.62, 1.35);
    shoe.position.set(side * 0.03, -0.64, 0.08);
    const lace = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 8, 20, Math.PI), white);
    lace.position.set(side * 0.03, -0.58, 0.27);
    hip.add(leg, shoe, lace);
    root.add(hip);
    return hip;
  });

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), new THREE.MeshBasicMaterial({ color: 0x143c49, transparent: true, opacity: 0.12, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.2;
  root.add(shadow);

  const hem = Float32Array.from(position.array);
  return { root, body, head, eyes, pupils, brows, smile, mouth, arms, legs, shadow, dome, hem, frames: 0 };
}

// the scalloped hem trails behind the body like jelly
export function wobble(rig: Rig, time: number, energy: number) {
  const position = rig.dome.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    const x = rig.hem[i * 3]!;
    const y = rig.hem[i * 3 + 1]!;
    const z = rig.hem[i * 3 + 2]!;
    if (y > -0.05) continue;
    const depth = Math.min(1, (-y - 0.05) / 0.55);
    const wave = Math.sin(time * 6 + Math.atan2(x, z) * 3) * (0.018 + energy) * depth;
    position.setXYZ(i, x * (1 + wave), y + wave * 0.6, z * (1 + wave));
  }
  position.needsUpdate = true;
  // normals are the costly part; every third frame is indistinguishable
  rig.frames = (rig.frames + 1) % 3;
  if (rig.frames === 0) rig.dome.computeVertexNormals();
}

export function apply(rig: Rig, pose: Pose) {
  rig.body.position.y = pose.lift;
  rig.body.scale.set(1 + (1 - pose.stretch) * 0.5, pose.stretch, 1 + (1 - pose.stretch) * 0.5);
  rig.body.rotation.set(pose.lean, pose.spin, pose.sway);
  rig.head.rotation.set(pose.nod, pose.turn, pose.tilt);
  rig.root.position.x = pose.slide;
  rig.arms[0]!.shoulder.rotation.set(pose.leftForward, 0, -pose.leftRaise);
  rig.arms[1]!.shoulder.rotation.set(pose.rightForward, 0, pose.rightRaise);
  rig.arms.forEach(({ elbow, side }) => { elbow.rotation.z = side * pose.elbow; });
  rig.legs[0]!.rotation.set(pose.step, 0, -Math.max(0, pose.step) * 0.5);
  rig.legs[1]!.rotation.set(-pose.step, 0, Math.max(0, -pose.step) * 0.5);
  rig.legs.forEach((leg) => { leg.position.y = -0.45 + pose.lift * 0.8; });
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
