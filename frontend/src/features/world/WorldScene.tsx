// The explorable room: you walk, Bubi wanders (or follows), and each corner opens a workspace feature.
import { useEffect, useRef, type RefObject } from "react";
import type { WorldPose } from "@deep-notes/shared";
import type { WorldPlayer } from "./useWorldPresence";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { apply, buildBubi, wobble } from "@/components/shared/Bubi3D";
import { GESTURE_SECONDS, IDLE_ACTIONS, poseFor, REST, type Pose } from "@/components/shared/bubiPose";
import { buildStationScene, type RoomContent, type StationScene } from "./stationScene";
import { doorSpot, OBSTACLES, pushOut } from "./worldLayout";
import { backdrop, bubbles, decorate, pipeline, plant, prefersCalm, rounded, tune, wallPaint, woodFloor } from "./look";
import { clampToRoom, nearestStation, ROOM, standingPoint, STATIONS, type Station } from "./worldLayout";

export type WorldHandle = { walkTo: (station: Station) => void; enter: (station: Station) => void; focus: (station: Station) => void; leave: () => void; surface: () => void; swipe: (direction: number) => void };

type Props = {
  activeLesson: Station | null;
  userId: string;
  players: RefObject<WorldPlayer[]>;
  pose: RefObject<WorldPose | null>;
  follow: boolean;
  onNear: (station: Station | null) => void;
  onOpen: (station: Station) => void;
  onEntered: (station: Station) => void;
  onFail: () => void;
  content: RoomContent;
  onPick: (sourceId: string) => void;
  /** a line for the game monitor while a game is being prepared */
  screenStatus?: string;
  /** a feature screen covers the room: redraw it rarely */
  covered?: boolean;
  handle: { current: WorldHandle | null };
};

const shared = new Map<string, THREE.MeshStandardMaterial>();
// one material per colour, so the static room can be merged into a few draw calls
function material(color: number, roughness = 0.6) {
  const key = `${color}:${roughness}`;
  let found = shared.get(key);
  if (!found) shared.set(key, (found = new THREE.MeshStandardMaterial({ color, roughness })));
  return found;
}

/** Collapses the opaque, unmoving meshes of a group into one mesh per material. */
function bake(source: THREE.Object3D, into: THREE.Object3D) {
  source.updateMatrixWorld(true);
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const rest: THREE.Mesh[] = [];
  source.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const surface = object.material as THREE.Material;
    if (surface.transparent) { rest.push(object); return; }
    const geometry = (object.geometry as THREE.BufferGeometry).clone().applyMatrix4(object.matrixWorld);
    batches.set(surface, [...(batches.get(surface) ?? []), geometry]);
  });
  rest.forEach((mesh) => { into.attach(mesh); });
  for (const [surface, parts] of batches) {
    const merged = mergeGeometries(parts);
    if (merged) into.add(new THREE.Mesh(merged, surface));
    parts.forEach((part) => part.dispose());
  }
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
  mesh.position.set(x, y, z);
  return mesh;
}

const HAIR = [0x2d2220, 0x4a3326, 0x1f1a1a, 0x6b4a2f];
const SKIN = [0xf2c9a0, 0xe0b088, 0xc99872, 0xf0c39a];

/** A small student: rounded body, shirt with collar, trousers, shoes, hair with a fringe, a face that blinks. */
function person(shirt: number, seed = 0) {
  const root = new THREE.Group();
  const skin = SKIN[seed % SKIN.length]!;
  const hairColor = HAIR[seed % HAIR.length]!;
  const body = new THREE.Group();
  root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), material(skin));
  head.position.y = 1.36;
  head.scale.set(1, 0.96, 0.94);
  // hair cap plus a fringe, so the head is not a bare ball
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.315, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), material(hairColor));
  hair.position.y = 1.39;
  hair.rotation.x = -0.18;
  const fringe = rounded(0.46, 0.1, 0.16, hairColor, 0, 1.58, 0.19, 0.04);
  fringe.rotation.x = -0.5;
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), material(0x1b1b1b));
    eye.position.set(side * 0.1, 1.38, 0.27);
    eye.scale.set(1, 1.25, 0.6);
    body.add(eye);
    return eye;
  });
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), material(0xf29b8f));
    cheek.position.set(side * 0.17, 1.29, 0.24);
    cheek.scale.set(1, 0.6, 0.4);
    body.add(cheek);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14, Math.PI), material(0x7a3b32));
  mouth.position.set(0, 1.26, 0.28);
  mouth.rotation.z = Math.PI;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 12), material(skin));
  neck.position.y = 1.07;
  const torso = rounded(0.5, 0.5, 0.32, shirt, 0, 0.8, 0, 0.13);
  const collar = rounded(0.26, 0.06, 0.12, 0xf7f3ea, 0, 1.03, 0.1, 0.02);
  const belt = rounded(0.5, 0.08, 0.33, 0x23404c, 0, 0.56, 0, 0.03);
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.54, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 4, 10), material(0x2f4b5c));
    leg.position.y = -0.24;
    const shoe = rounded(0.17, 0.09, 0.26, 0x3b2b25, 0, -0.5, 0.04, 0.04);
    hip.add(leg, shoe);
    body.add(hip);
    return hip;
  });
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.98, 0);
    shoulder.rotation.z = side * 0.12;
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 4, 10), material(shirt));
    sleeve.position.y = -0.1;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 10), material(skin));
    forearm.position.y = -0.3;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), material(skin));
    hand.position.y = -0.42;
    shoulder.add(sleeve, forearm, hand);
    body.add(shoulder);
    return shoulder;
  });
  body.add(head, hair, fringe, mouth, neck, torso, collar, belt);
  return { root, legs, arms, eyes, head };
}

function furniture(station: Station) {
  const group = new THREE.Group();
  const wood = 0xc8975f;
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => rounded(w, h, d, color, x, y, z, Math.min(0.05, Math.min(w, h, d) * 0.3));
  if (station.key === "learn") {
    group.add(box(1.8, 1.8, 0.4, wood, 0, 0.9, 0));
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 7; i += 1) group.add(box(0.16, 0.38, 0.1, [station.color, 0x25b8a8, 0xf2a63b, 0xd96c5f][(row + i) % 4]!, -0.66 + i * 0.22, 0.38 + row * 0.55, 0.22));
  } else if (station.key === "class" || station.key === "team") {
    group.add(box(2.2, 1.3, 0.1, wood, 0, 1.25, 0), box(2, 1.1, 0.12, station.color, 0, 1.25, 0.01), box(0.1, 0.7, 0.1, wood, -0.9, 0.35, 0), box(0.1, 0.7, 0.1, wood, 0.9, 0.35, 0));
    for (let i = 0; i < 4; i += 1) group.add(box(0.5 + (i % 2) * 0.4, 0.07, 0.02, 0xeaf6f2, -0.3 + (i % 2) * 0.4, 1.6 - i * 0.24, 0.09));
  } else if (station.key === "game") {
    group.add(box(1, 1.7, 0.7, station.color, 0, 0.85, 0), box(0.8, 0.6, 0.05, 0x143c49, 0, 1.2, 0.37), box(0.8, 0.12, 0.35, 0x143c49, 0, 0.78, 0.45));
  } else {
    group.add(box(1.7, 0.12, 0.9, wood, 0, 0.78, 0), box(0.5, 0.35, 0.05, station.color, 0, 1.05, -0.15));
    for (const x of [-0.75, 0.75]) for (const z of [-0.35, 0.35]) group.add(box(0.1, 0.76, 0.1, wood, x, 0.38, z));
  }
  const tint = new THREE.Color(station.color).lerp(new THREE.Color(0xf6ead8), 0.72).getHex();
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), material(tint, 0.95));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  const border = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.28, 48), material(new THREE.Color(station.color).lerp(new THREE.Color(0xffffff), 0.3).getHex(), 0.95));
  border.rotation.x = -Math.PI / 2;
  border.position.y = 0.014;
  group.add(rug, border);
  group.position.set(station.x, 0, station.z);
  group.lookAt(0, 0, station.z < 0 ? station.z + 6 : 0);
  return group;
}

export default function WorldScene({ activeLesson, userId, players, pose, follow, onNear, onOpen, onEntered, onFail, handle, content, onPick, screenStatus = "", covered = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const live = useRef({ activeLesson, follow, onNear, onOpen, onEntered, content, onPick, screenStatus, players, pose, onFail, covered });
  live.current = { activeLesson, follow, onNear, onOpen, onEntered, content, onPick, screenStatus, players, pose, onFail, covered };

  useEffect(() => {
    const element = host.current;
    const overlay = labels.current;
    if (!element || !overlay) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      live.current.onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    tune(renderer);
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let shadowTick = false;
    if (prefersCalm()) renderer.shadowMap.enabled = false;
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:manipulation";
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = backdrop();
    scene.fog = new THREE.Fog(0xf1ede3, 18, 34);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    // a warm key from the windows and a cooler, weaker sky fill, so shapes keep their shading
    scene.add(new THREE.HemisphereLight(0xdcefff, 0x8a6a48, 1.05));
    const sun = new THREE.DirectionalLight(0xffe2b8, 2.9);
    sun.position.set(5, 10, 6);
    sun.castShadow = true;
    // a small screen gets a lighter shadow map
    sun.shadow.mapSize.setScalar(window.innerWidth < 700 ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 4, far: 24 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    scene.add(sun);

    const still = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM.halfWidth * 2, 0.2, ROOM.halfDepth * 2), woodFloor(ROOM.halfWidth * 2, ROOM.halfDepth * 2));
    floor.position.y = -0.1;
    scene.add(floor);
    // a soft stage around the room, so a high camera never looks into empty space
    const stage = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 1 }));
    stage.rotation.x = -Math.PI / 2;
    stage.position.y = -0.21;
    stage.receiveShadow = true;
    scene.add(stage);
    const paint = wallPaint();
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM.halfWidth * 2, 4.6, 0.2), paint);
    backWall.position.set(0, 2.3, -ROOM.halfDepth - 0.1);
    scene.add(backWall);
    for (const side of [-1, 1]) {
      const low = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, ROOM.halfDepth * 2), paint);
      low.position.set(side * (ROOM.halfWidth + 0.1), 0.45, 0);
      scene.add(low);
      still.add(rounded(0.26, 0.08, ROOM.halfDepth * 2, 0xf7f3ea, side * (ROOM.halfWidth + 0.1), 0.94, 0, 0.03));
    }
    // wainscot and skirting on the back wall
    still.add(box(ROOM.halfWidth * 2, 0.8, 0.04, 0x9fd3c6, 0, 0.4, -ROOM.halfDepth + 0.02), box(ROOM.halfWidth * 2, 0.06, 0.06, 0xf7f3ea, 0, 0.82, -ROOM.halfDepth + 0.03), box(ROOM.halfWidth * 2, 0.12, 0.05, 0xf7f3ea, 0, 0.06, -ROOM.halfDepth + 0.04));
    // picture rail, a calmer upper band and a crown moulding: the wall reads as a real room, not a stage flat
    still.add(box(ROOM.halfWidth * 2, 0.07, 0.07, 0xf7f3ea, 0, 2.86, -ROOM.halfDepth + 0.03), box(ROOM.halfWidth * 2, 1.66, 0.03, 0xe9efe6, 0, 3.72, -ROOM.halfDepth + 0.015), box(ROOM.halfWidth * 2 + 0.4, 0.18, 0.22, 0xf7f3ea, 0, 4.55, -ROOM.halfDepth + 0.06));
    for (const x of [-5.5, -1.8, 1.8, 5.5]) {
      // pendant lamps hanging from the ceiling line
      const cord = box(0.02, 1.3, 0.02, 0x3a3a3a, x, 3.85, -ROOM.halfDepth + 0.9);
      const shade = rounded(0.46, 0.2, 0.46, 0xf2e3c4, x, 3.15, -ROOM.halfDepth + 0.9, 0.09);
      still.add(cord, shade);
    }
    [[-7.2, 5], [7.2, 5], [-7.2, -1], [7.2, -1]].forEach(([x, z], index) => still.add(plant(x!, z!, index + 1)));
    bake(still, scene);
    const decor = decorate(scene, -ROOM.halfDepth + 0.05, ROOM.halfWidth);
    // each corner keeps its own materials, so it can fade when it stands between the camera and you
    const corners = STATIONS.map((station) => {
      const group = new THREE.Group();
      bake(furniture(station), group);
      const surfaces: THREE.MeshStandardMaterial[] = [];
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const own = (object.material as THREE.MeshStandardMaterial).clone();
        object.material = own;
        surfaces.push(own);
      });
      scene.add(group);
      return { station, surfaces, fade: 1 };
    });
    const air = bubbles(26, ROOM.halfWidth - 0.6, ROOM.halfDepth - 0.6);
    scene.add(air.points);
    const calm = prefersCalm();
    const look = pipeline(renderer, scene, camera);
    // the two rooms you can walk into get a doorway
    const doors = new Map<string, THREE.Group>();
    const fadeOut = document.createElement("div");
    fadeOut.className = "world-fade";
    overlay.appendChild(fadeOut);
    for (const station of STATIONS.filter((item) => item.key === "game" || item.key === "companion")) {
      const door = new THREE.Group();
      const leaf = new THREE.Group();
      leaf.position.set(-0.55, 0, 0);
      leaf.add(box(1.1, 2.1, 0.08, station.color, 0.55, 1.05, 0), box(0.08, 0.08, 0.1, 0xf6e3b4, 0.95, 1.05, 0.07));
      const inside = new THREE.MeshStandardMaterial({ color: 0x132f38, emissive: 0xfff0c8, emissiveIntensity: 0 });
      const opening = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.02), inside);
      opening.position.set(0, 1.05, -0.07);
      const spill = new THREE.PointLight(0xffe2a8, 0, 5, 1.6);
      spill.position.set(0, 1.3, 0.5);
      door.add(box(0.14, 2.3, 0.2, 0x8a6239, -0.64, 1.15, 0), box(0.14, 2.3, 0.2, 0x8a6239, 0.64, 1.15, 0), box(1.42, 0.14, 0.2, 0x8a6239, 0, 2.28, 0), opening, spill, leaf);
      door.userData.glow = inside;
      door.userData.spill = spill;
      door.position.set(doorSpot(station).x, 0, doorSpot(station).z);
      door.userData.leaf = leaf;
      scene.add(door);
      doors.set(station.key, door);
    }

    const shade = (root: THREE.Object3D) => root.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || (object.material as THREE.Material).transparent) return;
      object.castShadow = object !== floor;
      object.receiveShadow = true;
    });
    const tags: { element: HTMLElement; anchor: () => THREE.Vector3; rank: number; station?: Station }[] = [];
    const tag = (text: string, className: string, anchor: () => THREE.Vector3, rank = 3, station?: Station) => {
      const node = document.createElement("span");
      node.className = `world-tag ${className}`;
      node.textContent = text;
      overlay.appendChild(node);
      tags.push({ element: node, anchor, rank, station });
      return node;
    };
    STATIONS.forEach((station) => {
      const node = tag(station.label, "world-tag--go", () => new THREE.Vector3(station.x, 2.35, station.z), 3, station);
      node.addEventListener("click", () => live.current.onOpen(station));
    });

    const appearance = (id: string) => {
      let hash = 0;
      for (const letter of id) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0;
      return {
        hash,
        color: new THREE.Color().setHSL((hash % 360) / 360, 0.52, 0.44).getHex(),
      };
    };
    const local = appearance(userId);
    const me = person(local.color, local.hash);
    me.root.position.set(((local.hash % 11) - 5) * 0.35, 0, 1);
    scene.add(me.root);
    tag("Kamu", "world-tag--me", () => me.root.position.clone().setY(1.95), 0);

    const others = new Map<string, ReturnType<typeof person> & { label: HTMLElement }>();
    function syncPlayers(now: number, delta: number) {
      const active = live.current.players.current.filter((player) => now - player.observedAt + player.ageMs < 15_000);
      for (const [id, avatar] of others) {
        if (active.some((player) => player.userId === id)) continue;
        avatar.root.removeFromParent();
        avatar.root.traverse((item) => { if (item instanceof THREE.Mesh) item.geometry.dispose(); });
        const tagIndex = tags.findIndex((item) => item.element === avatar.label);
        if (tagIndex !== -1) tags.splice(tagIndex, 1);
        avatar.label.remove();
        others.delete(id);
      }
      for (const player of active) {
        let avatar = others.get(player.userId);
        if (!avatar) {
          const style = appearance(player.userId);
          const model = person(style.color, style.hash);
          model.root.position.set(player.x, 0, player.z);
          model.root.rotation.y = player.yaw;
          shade(model.root);
          scene.add(model.root);
          const label = tag(player.name, "world-tag--friend", () => model.root.position.clone().setY(1.95), 2);
          label.dataset.playerId = player.userId;
          avatar = { ...model, label };
          others.set(player.userId, avatar);
        }
        const area = STATIONS.find((station) => station.key === player.area);
        const name = area ? `${player.name} · ${area.label}` : player.name;
        if (avatar.label.textContent !== name) avatar.label.textContent = name;
        avatar.root.visible = !show || closeUp?.key === player.area;
        const root = avatar.root;
        root.position.x = THREE.MathUtils.damp(root.position.x, player.x, 14, delta);
        root.position.z = THREE.MathUtils.damp(root.position.z, player.z, 14, delta);
        const offset = player.yaw - root.rotation.y;
        root.rotation.y += Math.atan2(Math.sin(offset), Math.cos(offset)) * (1 - Math.exp(-delta * 14));
        step(avatar, !calm && player.moving && now - player.observedAt + player.ageMs < 1000, now / 1000);
      }
    }

    const rig = buildBubi();
    const bubi = new THREE.Group();
    rig.root.scale.setScalar(0.62);
    rig.root.position.y = 0.76;
    bubi.add(rig.root);
    bubi.position.set(1.6, 0, 0);
    scene.add(bubi);
    const bubble = tag("Hai! Ajak aku keliling.", "world-tag--bubi", () => bubi.position.clone().setY(1.9), 1);

    let jump = 0;
    let airborne = 0;
    let chatting = 0;
    shade(scene);
    const keys = new Set<string>();
    let target: { x: number; z: number; open?: Station } | null = null;
    let near: Station | null = null;
    let entry: { station: Station; door: THREE.Group; at: number | null } | null = null;
    let closeUp: Station | null = null;
    let show: { scene: StationScene; at: number } | null = null;
    // clicking the game monitor flies the camera into it
    let dive: { at: number } | null = null;
    const clearShow = () => {
      dive = null;
      show?.scene.dispose();
      show = null;
      me.root.visible = true;
      doors.forEach((door) => { door.visible = true; });
      bubi.visible = true;
      others.forEach((friend) => { friend.root.visible = true; });
      overlay.classList.remove("world-labels--hidden");
    };
    handle.current = {
      walkTo: (station) => { yaw = 0; clearShow(); entry = null; closeUp = null; target = { ...standingPoint(station), open: station }; },
      focus: (station) => {
        yaw = 0;
        zoom = 1;
        clearShow();
        closeUp = station;
        show = { scene: buildStationScene(station, live.current.content), at: performance.now() / 1000 };
        scene.add(show.scene.group);
        shade(show.scene.group);
        me.root.visible = false;
        bubi.visible = false;
        others.forEach((friend) => { friend.root.visible = false; });
        overlay.classList.add("world-labels--hidden");
        // in a close-up the doorway frame would stand in front of the corner, so it steps aside
        doors.forEach((door) => { door.userData.leaf.rotation.y = 0; door.visible = false; });
        if (!doors.has(station.key)) target = { ...standingPoint(station) }; },
      enter: (station) => {
        const door = doors.get(station.key);
        if (!door) return;
        entry = { station, door, at: null };
        target = { x: door.position.x, z: door.position.z + 0.8 };
      },
      surface: () => { dive = null; },
      swipe: (direction) => { show?.scene.swipe?.(direction); },
      leave: () => {
        clearShow();
        closeUp = null;
        if (!entry) return;
        me.root.scale.setScalar(1);
        bubi.scale.setScalar(1);
        me.root.position.set(entry.door.position.x, 0, entry.door.position.z + 1.2);
        fadeOut.style.opacity = "0";
        entry.door.userData.leaf.rotation.y = 0;
        (entry.door.userData.glow as THREE.MeshStandardMaterial).emissiveIntensity = 0;
        (entry.door.userData.spill as THREE.PointLight).intensity = 0;
        entry = null;
      },
    };

    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
    const down = (event: KeyboardEvent) => {
      if (typing()) return;
      const key = event.key.toLowerCase();
      if (key === " ") { event.preventDefault(); if (airborne === 0) { jump = 4.6; bubble.textContent = "Hup! Aku juga!"; chatting = performance.now() / 1000 + 2; } }
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) { keys.add(key); target = null; event.preventDefault(); }
      if (key === "e" && near) live.current.onOpen(near);
    };
    const up = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);

    const velocity = new THREE.Vector2();
    let yaw = 0;
    let drag: { x: number; moved: number; start: number; yaw: number } | null = null;
    const chat = ["Seru ya jalan-jalan sambil belajar!", "Mau main? Ayo ke Arena game.", "Bingung? Masuk Pojok tanya Bubi.", "Tekan spasi, kita lompat bareng!", "Sudah catat poin pentingnya?"];
    let said = 0;
    const ray = new THREE.Raycaster();
    const click = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1), camera);
      if (show) {
        const picked = show.scene.pick(ray);
        if (picked === "game:prev" || picked === "game:next") { show.scene.swipe?.(picked === "game:prev" ? -1 : 1); return; }
        if (picked?.startsWith("game:play:")) {
          dive = { at: performance.now() / 1000 };
          live.current.onPick(`game:${picked.slice(10)}`);
          return;
        }
        if (picked) live.current.onPick(picked);
        return;
      }
      if (ray.intersectObject(rig.root, true).length) {
        said = (said + 1) % chat.length;
        bubble.textContent = chat[said]!;
        act = { clip: IDLE_ACTIONS[said % IDLE_ACTIONS.length]!, at: performance.now() / 1000 };
        chatting = act.at + 4;
        return;
      }
      const hit = ray.intersectObject(floor)[0];
      if (hit) target = clampToRoom(hit.point.x, hit.point.z);
    };
    const press = (event: PointerEvent) => { drag = { x: event.clientX, moved: 0, start: event.clientX, yaw }; };
    const turn = (event: PointerEvent) => {
      if (!drag) return;
      const shift = event.clientX - drag.x;
      drag.moved += Math.abs(shift);
      drag.x = event.clientX;
      yaw -= shift * 0.006;
    };
    // a press that barely moved is a tap on the floor or on Bubi; otherwise it turned the camera
    const release = (event: PointerEvent) => {
      if (drag && drag.moved < 8) click(event);
      else if (drag && show?.scene.swipe && Math.abs(event.clientX - drag.start) > 50) { show.scene.swipe(event.clientX < drag.start ? 1 : -1); yaw = drag.yaw; }
      drag = null;
    };
    renderer.domElement.addEventListener("pointerdown", press);
    window.addEventListener("pointermove", turn);
    renderer.domElement.addEventListener("pointerup", release);
    let zoom = 1;
    const wheel = (event: WheelEvent) => { event.preventDefault(); zoom = THREE.MathUtils.clamp(zoom + event.deltaY * 0.001, 0.55, 1.6); };
    renderer.domElement.addEventListener("wheel", wheel, { passive: false });
    const rotate = (event: Event) => { yaw += (event as CustomEvent<number>).detail; };
    element.addEventListener("world-rotate", rotate);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      look.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    sizes?.observe(element);

    const step = (walker: ReturnType<typeof person>, moving: boolean, time: number) => {
      const swing = moving ? Math.sin(time * 11) * 0.7 : 0;
      walker.legs[0]!.rotation.x = swing;
      walker.legs[1]!.rotation.x = -swing;
      walker.arms[0]!.rotation.x = -swing;
      walker.arms[1]!.rotation.x = swing;
      // blink every few seconds (each walker on its own beat)
      const lid = (time * 0.37 + walker.legs[0]!.id * 0.13) % 1 < 0.035 ? 0.15 : 1;
      walker.eyes.forEach((eye) => { eye.scale.y = 1.25 * lid; });
    };
    const turnTo = (object: THREE.Object3D, dx: number, dz: number, delta: number) => {
      const wanted = Math.atan2(dx, dz);
      const difference = Math.atan2(Math.sin(wanted - object.rotation.y), Math.cos(wanted - object.rotation.y));
      object.rotation.y += difference * Math.min(1, delta * 12);
    };

    const pose: Pose = { ...REST };
    let act = { clip: IDLE_ACTIONS[0]!, at: 0 };
    let errand = standingPoint(STATIONS[1]!);
    let errandStation = STATIONS[1]!;
    let waitUntil = 0;
    const focus = me.root.position.clone();
    camera.position.set(0, 4.4, 8);
    const gazeAt = new THREE.Vector3(0, 0.9, 0);
    let last = performance.now();

    let coveredSince = 0;
    const labelSizes = new WeakMap<HTMLElement, [number, number]>();
    let sizeTick = 0;
    renderer.setAnimationLoop((now: number) => {
      // under a covering screen (after its opening animation) the room only needs a frame now and then
      if (live.current.covered) {
        coveredSince ||= now;
        if (now - coveredSince > 700 && now - last < 100) return;
      } else coveredSince = 0;
      // capped higher than before, so a slow device walks at the same speed instead of in slow motion
      const delta = Math.min(0.1, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const position = me.root.position;

      let dx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      let dz = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
      if (!dx && !dz && target) {
        dx = target.x - position.x;
        dz = target.z - position.z;
        if (Math.hypot(dx, dz) < 0.12) {
          const open = target.open;
          target = null;
          dx = 0;
          dz = 0;
          if (open) turnTo(me.root, open.x - position.x, open.z - position.z, 1);
        }
      }
      if (entry) {
        // arrive, swing the door open, step through and shrink out of sight, then show the room
        const doorway = entry.door.position;
        if (entry.at === null && !target) entry.at = time;
        // after the walk-through `at` is Infinity: keep the finished pose instead of computing with it
        if (entry.at !== null && Number.isFinite(entry.at)) {
          const progress = Math.min(1, (time - entry.at) / 1.4);
          entry.door.userData.leaf.rotation.y = -Math.min(1, progress * 2.2) * 1.7;
          // light pours out of the room as the door opens
          const open = Math.min(1, progress * 2.2);
          (entry.door.userData.glow as THREE.MeshStandardMaterial).emissiveIntensity = open * 1.1;
          (entry.door.userData.spill as THREE.PointLight).intensity = open * 3.2;
          const walk = Math.max(0, progress - 0.3) / 0.7;
          position.z = doorway.z + 0.8 - walk;
          me.root.scale.setScalar(1 - walk * 0.55);
          bubi.position.set(doorway.x + 0.5 * (1 - walk), 0, doorway.z + 1.2 - walk * 1.2);
          bubi.scale.setScalar(1 - walk * 0.55);
          turnTo(me.root, 0, -1, delta);
          bubble.textContent = "Ayo masuk!";
          fadeOut.style.opacity = String(Math.max(0, (progress - 0.55) / 0.45));
          if (progress >= 1) { const station = entry.station; entry.at = Number.POSITIVE_INFINITY; live.current.onEntered(station); window.setTimeout(() => { fadeOut.style.opacity = "0"; }, 650); }
        }
        dx = entry.at === null ? dx : 0;
        dz = entry.at === null ? dz : 0;
      }
      // keys move relative to where the camera looks
      if (keys.size && (dx || dz)) {
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        [dx, dz] = [dx * cos + dz * sin, dz * cos - dx * sin];
      }
      const length = Math.hypot(dx, dz) || 1;
      const ease = Math.min(1, delta * 12);
      velocity.x += ((dx / length) * 4.2 - velocity.x) * ease;
      velocity.y += ((dz / length) * 4.2 - velocity.y) * ease;
      const moving = velocity.length() > 0.35;
      if (moving) {
        const people = [...[...others.values()].map((friend) => ({ x: friend.root.position.x, z: friend.root.position.z, r: 0.3 })), { x: bubi.position.x, z: bubi.position.z, r: 0.55 }];
        const free = clampToRoom(position.x + velocity.x * delta, position.z + velocity.y * delta);
        // the door walk goes through its frame on purpose
        const next = entry ? free : pushOut(free.x, free.z, [...OBSTACLES, ...people]);
        // a tap target that sits inside something is reached when the walker can get no closer
        if (target && Math.hypot(next.x - position.x, next.z - position.z) < delta * 0.6) target = null;
        position.x = next.x;
        position.z = next.z;
        turnTo(me.root, velocity.x, velocity.y, delta);
      }
      step(me, moving, time);
      if (jump !== 0 || airborne > 0) {
        airborne = Math.max(0, airborne + jump * delta);
        jump = airborne === 0 ? 0 : jump - 13 * delta;
      }
      position.y = airborne > 0 ? airborne : moving ? Math.abs(Math.sin(time * 11)) * 0.06 : 0;
      syncPlayers(now, delta);

      const found = nearestStation(position.x, position.z);
      if (found !== near) { near = found; live.current.onNear(found); }
      const heading = me.root.rotation.y;
      live.current.pose.current = {
        x: THREE.MathUtils.clamp(position.x, -ROOM.halfWidth, ROOM.halfWidth),
        z: THREE.MathUtils.clamp(position.z, -ROOM.halfDepth, ROOM.halfDepth),
        yaw: Math.atan2(Math.sin(heading), Math.cos(heading)),
        moving: moving || Boolean(entry?.at && Number.isFinite(entry.at)),
        area: (live.current.activeLesson?.key ?? closeUp?.key ?? entry?.station.key ?? found?.key ?? null) as WorldPose["area"],
      };

      // Bubi follows when asked, otherwise strolls between stations
      let goal: { x: number; z: number } | null = null;
      if (entry?.at != null && Number.isFinite(entry.at)) {
        // the door animation moves Bubi
      } else if (closeUp) {
        if (entry) bubi.scale.setScalar(1);
        const side = { x: closeUp.x - 1.6, z: closeUp.z + 0.3 };
        if (Math.hypot(side.x - bubi.position.x, side.z - bubi.position.z) > 0.2) goal = side;
        bubble.textContent = closeUp.hint;
      } else if (live.current.follow) {
        if (Math.hypot(position.x - bubi.position.x, position.z - bubi.position.z) > 1.5) goal = position;
        if (time > chatting) bubble.textContent = near ? near.hint : moving ? "Aku ikut! Ke mana kita?" : "Klik aku kalau mau ngobrol.";
      } else if (time > waitUntil) {
        goal = errand;
        if (Math.hypot(errand.x - bubi.position.x, errand.z - bubi.position.z) < 0.2) {
          bubble.textContent = errandStation.hint;
          waitUntil = time + 3.5;
          errandStation = STATIONS[Math.floor(Math.random() * STATIONS.length)]!;
          errand = standingPoint(errandStation);
          goal = null;
        }
      }
      const walking = Boolean(goal);
      if (goal) {
        const gx = goal.x - bubi.position.x;
        const gz = goal.z - bubi.position.z;
        const length = Math.hypot(gx, gz) || 1;
        const speed = live.current.follow ? 3.2 : 1.7;
        bubi.position.x += (gx / length) * speed * delta;
        bubi.position.z += (gz / length) * speed * delta;
        turnTo(bubi, gx, gz, delta);
      } else {
        // standing still, Bubi turns to face you; while chatting it faces the camera so you see its face
        const toX = time < chatting ? camera.position.x - bubi.position.x : position.x - bubi.position.x;
        const toZ = time < chatting ? camera.position.z - bubi.position.z : position.z - bubi.position.z;
        turnTo(bubi, toX, toZ, delta * 0.6);
      }
      if (!closeUp && !(entry && entry.at !== null)) {
        // Bubi is solid too: furniture, you and the members push it aside, walking or standing
        const bodies = [{ x: position.x, z: position.z, r: 0.3 }, ...[...others.values()].map((other) => ({ x: other.root.position.x, z: other.root.position.z, r: 0.3 }))];
        const solid = pushOut(bubi.position.x, bubi.position.z, [...OBSTACLES, ...bodies], 0.55);
        bubi.position.x = THREE.MathUtils.damp(bubi.position.x, solid.x, 14, delta);
        bubi.position.z = THREE.MathUtils.damp(bubi.position.z, solid.z, 14, delta);
      }
      if (time - act.at > GESTURE_SECONDS + 1.5) act = { clip: IDLE_ACTIONS[Math.floor(Math.random() * IDLE_ACTIONS.length)]!, at: time };
      const wanted = walking
        ? { ...poseFor("idle", 0, time), step: Math.sin(time * 9) * 0.75, lift: Math.abs(Math.sin(time * 9)) * 0.16, stretch: 0.95 + Math.abs(Math.sin(time * 9)) * 0.09, sway: Math.sin(time * 9) * 0.13, lean: 0.14, leftForward: Math.sin(time * 9) * 0.75, rightForward: -Math.sin(time * 9) * 0.75 }
        : poseFor(act.clip, time - act.at, time);
      for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = THREE.MathUtils.damp(pose[key], wanted[key], 11, delta);
      apply(rig, { ...pose, slide: 0 });
      rig.root.position.y = 0.76 + airborne * 0.8;
      wobble(rig, time, walking ? 0.03 : 0);

      focus.lerp(position, 1 - Math.exp(-delta * 7));
      const eye = new THREE.Vector3();
      const aim = new THREE.Vector3();
      const narrow = camera.aspect < 1 ? 1.35 : 1;
      if (show) {
        show.scene.update(time - show.at);
        show.scene.status?.(live.current.screenStatus);
        eye.copy(show.scene.eye);
        aim.copy(show.scene.aim);
        // dragging orbits the corner, the wheel moves closer or further
        const offset = eye.clone().sub(aim).multiplyScalar(zoom * (camera.aspect < 1 ? (closeUp?.key === "game" ? 2.25 : 1.75) : 1)).applyAxisAngle(camera.up, THREE.MathUtils.clamp(yaw, -1.2, 1.2));
        eye.copy(aim).add(offset);
        if (dive && show.scene.screen) {
          // fly into the monitor until its picture fills the view
          const into = 1 - Math.pow(1 - Math.min(1, (time - dive.at) / 0.9), 3);
          const { centre, facing } = show.scene.screen;
          eye.lerp(centre.clone().addScaledVector(facing, camera.aspect < 1 ? 1.35 : 1.02), into);
          aim.lerp(centre, into);
        }
      } else if (entry && entry.at !== null) {
        const doorway = entry.door.position;
        eye.set(doorway.x * 0.85, 2.4, doorway.z + 4.2);
        aim.set(doorway.x, 1.2, doorway.z);
      } else if (closeUp) {
        // fly in front of the corner; it sits left of centre so the panel has room on the right
        const side = camera.aspect > 1 ? 1.1 : 0;
        eye.set(closeUp.x * 0.7 + side, 2.7, closeUp.z + 4.6);
        aim.set(closeUp.x + side, 1.1, closeUp.z);
      } else {
        eye.set(focus.x + Math.sin(yaw) * 7 * narrow * zoom, 4.4 * narrow * zoom, focus.z + Math.cos(yaw) * 7 * narrow * zoom);
        aim.set(focus.x - Math.sin(yaw) * 0.8, 0.9, focus.z - Math.cos(yaw) * 0.8);
      }
      // long moves arc upwards like a crane shot, so the camera never skims through the floor or furniture
      if (!dive) eye.y += Math.min(2.6, camera.position.distanceTo(eye) * 0.38);
      const glide = 1 - Math.exp(-delta * 4.5);
      camera.position.lerp(eye, glide);
      gazeAt.lerp(aim, glide);
      camera.lookAt(gazeAt);
      decor.update(time);
      if (!calm) air.update(delta, time);
      // a corner standing between the camera and you turns see-through
      const toMe = position.clone().setY(1).sub(camera.position);
      const reach = toMe.length();
      toMe.normalize();
      for (const corner of corners) {
        const centre = new THREE.Vector3(corner.station.x, 1, corner.station.z).sub(camera.position);
        const along = centre.dot(toMe);
        const off = centre.clone().sub(toMe.clone().multiplyScalar(along)).length();
        const blocks = !show && along > 0.5 && along < reach - 0.6 && off < 1.35;
        corner.fade = THREE.MathUtils.damp(corner.fade, blocks ? 0.18 : 1, 8, delta);
        const solid = corner.fade > 0.98;
        for (const surface of corner.surfaces) {
          if (surface.transparent === solid) { surface.transparent = !solid; surface.depthWrite = solid; surface.needsUpdate = true; }
          surface.opacity = solid ? 1 : corner.fade;
        }
      }
      // shadows are redrawn every other frame; the figures move slowly enough that it does not show
      shadowTick = !shadowTick;
      renderer.shadowMap.needsUpdate = shadowTick;
      look.render();

      const width = element.clientWidth;
      const height = element.clientHeight;
      const placed: { left: number; top: number; right: number; bottom: number }[] = [];
      // your own figure is never covered by a label
      if (me.root.visible) {
        const feet = position.clone().setY(0.1).project(camera);
        const top = position.clone().setY(1.75).project(camera);
        const cx = ((feet.x + 1) / 2) * width;
        const half = Math.max(26, (((1 - feet.y) / 2) - ((1 - top.y) / 2)) * height * 0.22);
        placed.push({ left: cx - half, right: cx + half, top: ((1 - top.y) / 2) * height + 8, bottom: ((1 - feet.y) / 2) * height });
      }
      const faded = new Set(corners.filter((corner) => corner.fade < 0.7).map((corner) => corner.station));
      sizeTick = (sizeTick + 1) % 30;
      const ordered = tags.map((item) => ({ item, rank: item.station && item.station === near ? 0.5 : item.rank })).sort((a, b) => a.rank - b.rank);
      for (const { item } of ordered) {
        const point = item.anchor().project(camera);
        const x = ((point.x + 1) / 2) * width;
        const y = ((1 - point.y) / 2) * height;
        // label sizes are read every half second, not every frame: reading one after moving another forces a
        // full layout of the page for each label
        if (sizeTick === 0 || !labelSizes.has(item.element)) labelSizes.set(item.element, [item.element.offsetWidth, item.element.offsetHeight]);
        const [w, h] = labelSizes.get(item.element)!;
        item.element.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
        const rect = { left: x - w / 2 - 4, right: x + w / 2 + 4, top: y - h - 3, bottom: y + 3 };
        const clash = placed.some((other) => rect.left < other.right && rect.right > other.left && rect.top < other.bottom && rect.bottom > other.top);
        const far = item.station ? Math.hypot(item.station.x - position.x, item.station.z - position.z) > 5.5 : false;
        item.element.classList.toggle("world-tag--far", far);
        const playerId = item.element.dataset.playerId;
        const shown = point.z < 1 && !clash && !(item.station && faded.has(item.station))
          && (!playerId || others.get(playerId)?.root.visible);
        item.element.classList.toggle("world-tag--hidden", !shown);
        if (shown) placed.push(rect);
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      show?.scene.dispose();
      look.dispose();
      air.dispose();
      handle.current = null;
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      renderer.domElement.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", turn);
      renderer.domElement.removeEventListener("pointerup", release);
      renderer.domElement.removeEventListener("wheel", wheel);
      element.removeEventListener("world-rotate", rotate);
      sizes?.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        (Array.isArray(object.material) ? object.material : [object.material]).forEach((item) => item.dispose());
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      overlay.replaceChildren();
    };
  }, [handle, userId]);

  return (
    <div className="relative size-full overflow-hidden bg-secondary">
      <div className="size-full" ref={host} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" ref={labels} />
    </div>
  );
}
