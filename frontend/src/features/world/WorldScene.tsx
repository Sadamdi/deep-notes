// The explorable room: you walk, Bubi wanders (or follows), and each corner opens a workspace feature.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { apply, buildBubi, wobble } from "@/components/shared/Bubi3D";
import { GESTURE_SECONDS, IDLE_ACTIONS, poseFor, REST, type Pose } from "@/components/shared/bubiPose";
import { buildStationScene, type RoomContent, type StationScene } from "./stationScene";
import { OBSTACLES, pushOut } from "./worldLayout";
import { clampToRoom, nearestStation, ROOM, standingPoint, STATIONS, type Station } from "./worldLayout";

export type WorldHandle = { walkTo: (station: Station) => void; enter: (station: Station) => void; focus: (station: Station) => void; leave: () => void };

type Props = {
  friends: readonly string[];
  follow: boolean;
  onNear: (station: Station | null) => void;
  onOpen: (station: Station) => void;
  onEntered: (station: Station) => void;
  onFail: () => void;
  content: RoomContent;
  onPick: (sourceId: string) => void;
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
function bake(source: THREE.Object3D, into: THREE.Scene) {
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

function person(shirt: number) {
  const root = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18), material(0xf2c9a0));
  head.position.y = 1.32;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), material(0x2d2220));
  hair.position.y = 1.35;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.34, 6, 16), material(shirt));
  torso.position.y = 0.76;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), material(0x1b1b1b));
    eye.position.set(side * 0.12, 1.34, 0.31);
    root.add(eye);
  }
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.48, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 4, 10), material(0x23404c));
    leg.position.y = -0.24;
    hip.add(leg);
    root.add(hip);
    return hip;
  });
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.32, 0.96, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 10), material(shirt));
    arm.position.y = -0.2;
    shoulder.add(arm);
    root.add(shoulder);
    return shoulder;
  });
  root.add(head, hair, torso);
  return { root, legs, arms };
}

function furniture(station: Station) {
  const group = new THREE.Group();
  const wood = 0xc8975f;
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
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40), new THREE.MeshStandardMaterial({ color: station.color, transparent: true, opacity: 0.22 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  group.add(rug);
  group.position.set(station.x, 0, station.z);
  group.lookAt(0, 0, station.z < 0 ? station.z + 6 : 0);
  return group;
}

export default function WorldScene({ friends, follow, onNear, onOpen, onEntered, onFail, handle, content, onPick }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const live = useRef({ follow, onNear, onOpen, onEntered, content, onPick });
  live.current = { follow, onNear, onOpen, onEntered, content, onPick };

  useEffect(() => {
    const element = host.current;
    const overlay = labels.current;
    if (!element || !overlay) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:manipulation";
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdff3ee);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x9c805c, 1.4));
    const sun = new THREE.DirectionalLight(0xffe9c8, 2.3);
    sun.position.set(5, 10, 6);
    sun.castShadow = true;
    // a small screen gets a lighter shadow map
    sun.shadow.mapSize.setScalar(window.innerWidth < 700 ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 4, far: 24 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const still = new THREE.Group();
    const floor = box(ROOM.halfWidth * 2, 0.2, ROOM.halfDepth * 2, 0xe8c99b, 0, -0.1, 0);
    scene.add(floor);
    for (let i = -ROOM.halfWidth + 1; i < ROOM.halfWidth; i += 1) still.add(box(0.02, 0.005, ROOM.halfDepth * 2, 0xd3ae7d, i, 0.004, 0));
    still.add(box(ROOM.halfWidth * 2, 2.4, 0.2, 0xbfe6dc, 0, 1.2, -ROOM.halfDepth - 0.1));
    for (const side of [-1, 1]) still.add(box(0.2, 0.9, ROOM.halfDepth * 2, 0xbfe6dc, side * (ROOM.halfWidth + 0.1), 0.45, 0));
    for (const [x, z] of [[-7.2, 5], [7.2, 5], [-7.2, -1], [7.2, -1]] as const) {
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), material(0x4f9d69));
      leaves.position.set(x, 1, z);
      still.add(box(0.45, 0.5, 0.45, 0xb5654a, x, 0.25, z), leaves);
    }
    STATIONS.forEach((station) => still.add(furniture(station)));
    bake(still, scene);
    // the two rooms you can walk into get a doorway
    const doors = new Map<string, THREE.Group>();
    for (const station of STATIONS.filter((item) => item.key === "game" || item.key === "companion")) {
      const door = new THREE.Group();
      const leaf = new THREE.Group();
      leaf.position.set(-0.55, 0, 0);
      leaf.add(box(1.1, 2.1, 0.08, station.color, 0.55, 1.05, 0), box(0.08, 0.08, 0.1, 0xf6e3b4, 0.95, 1.05, 0.07));
      door.add(box(0.14, 2.3, 0.2, 0x8a6239, -0.64, 1.15, 0), box(0.14, 2.3, 0.2, 0x8a6239, 0.64, 1.15, 0), box(1.42, 0.14, 0.2, 0x8a6239, 0, 2.28, 0), box(1.1, 2.1, 0.02, 0x132f38, 0, 1.05, -0.07), leaf);
      door.position.set(station.x + (station.x > 0 ? -1.55 : 1.55), 0, station.z - 0.35);
      door.userData.leaf = leaf;
      scene.add(door);
      doors.set(station.key, door);
    }

    const shade = (root: THREE.Object3D) => root.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || (object.material as THREE.Material).transparent) return;
      object.castShadow = object !== floor;
      object.receiveShadow = true;
    });
    const tags: { element: HTMLElement; anchor: () => THREE.Vector3 }[] = [];
    const tag = (text: string, className: string, anchor: () => THREE.Vector3) => {
      const node = document.createElement("span");
      node.className = `world-tag ${className}`;
      node.textContent = text;
      overlay.appendChild(node);
      tags.push({ element: node, anchor });
      return node;
    };
    STATIONS.forEach((station) => {
      const node = tag(station.label, "world-tag--go", () => new THREE.Vector3(station.x, 2.35, station.z));
      node.addEventListener("click", () => live.current.onOpen(station));
    });

    const me = person(0x25b8a8);
    me.root.position.set(0, 0, 1);
    scene.add(me.root);
    tag("Kamu", "world-tag--me", () => me.root.position.clone().setY(1.95));

    const shirts = [0x8f6fd8, 0xf2a63b, 0xd96c5f, 0x4a90d9, 0x7ab55c];
    const others = friends.slice(0, 5).map((name, index) => {
      const friend = person(shirts[index % shirts.length]!);
      const station = STATIONS[(index * 2 + 4) % STATIONS.length]!;
      const spot = standingPoint(station);
      friend.root.position.set(spot.x + 0.7, 0, spot.z);
      friend.root.lookAt(station.x, 0, station.z);
      scene.add(friend.root);
      tag(name, "world-tag--friend", () => friend.root.position.clone().setY(1.95));
      return friend;
    });

    const rig = buildBubi();
    const bubi = new THREE.Group();
    rig.root.scale.setScalar(0.62);
    rig.root.position.y = 0.76;
    bubi.add(rig.root);
    bubi.position.set(1.6, 0, 0);
    scene.add(bubi);
    const bubble = tag("Hai! Ajak aku keliling.", "world-tag--bubi", () => bubi.position.clone().setY(1.9));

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
    const clearShow = () => {
      show?.scene.dispose();
      show = null;
      me.root.visible = true;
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
        if (!doors.has(station.key)) target = { ...standingPoint(station) }; },
      enter: (station) => {
        const door = doors.get(station.key);
        if (!door) return;
        entry = { station, door, at: null };
        target = { x: door.position.x, z: door.position.z + 0.8 };
      },
      leave: () => {
        clearShow();
        closeUp = null;
        if (!entry) return;
        me.root.scale.setScalar(1);
        bubi.scale.setScalar(1);
        me.root.position.set(entry.door.position.x, 0, entry.door.position.z + 1.2);
        entry.door.userData.leaf.rotation.y = 0;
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
    let drag: { x: number; moved: number } | null = null;
    const chat = ["Seru ya jalan-jalan sambil belajar!", "Mau main? Ayo ke Arena game.", "Bingung? Masuk Pojok tanya Bubi.", "Tekan spasi, kita lompat bareng!", "Sudah catat poin pentingnya?"];
    let said = 0;
    const ray = new THREE.Raycaster();
    const click = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1), camera);
      if (show) {
        const picked = show.scene.pick(ray);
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
    const press = (event: PointerEvent) => { drag = { x: event.clientX, moved: 0 }; };
    const turn = (event: PointerEvent) => {
      if (!drag) return;
      const shift = event.clientX - drag.x;
      drag.moved += Math.abs(shift);
      drag.x = event.clientX;
      yaw -= shift * 0.006;
    };
    // a press that barely moved is a tap on the floor or on Bubi; otherwise it turned the camera
    const release = (event: PointerEvent) => { if (drag && drag.moved < 8) click(event); drag = null; };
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

    renderer.setAnimationLoop((now: number) => {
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
        if (entry.at !== null) {
          const progress = Math.min(1, (time - entry.at) / 1.4);
          entry.door.userData.leaf.rotation.y = -Math.min(1, progress * 2.2) * 1.7;
          const walk = Math.max(0, progress - 0.3) / 0.7;
          position.z = doorway.z + 0.8 - walk;
          me.root.scale.setScalar(1 - walk * 0.55);
          bubi.position.set(doorway.x + 0.5 * (1 - walk), 0, doorway.z + 1.2 - walk * 1.2);
          bubi.scale.setScalar(1 - walk * 0.55);
          turnTo(me.root, 0, -1, delta);
          bubble.textContent = "Ayo masuk!";
          if (progress >= 1) { const station = entry.station; entry.at = Number.POSITIVE_INFINITY; live.current.onEntered(station); }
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
        const people = [...others.map((friend) => ({ x: friend.root.position.x, z: friend.root.position.z, r: 0.55 })), { x: bubi.position.x, z: bubi.position.z, r: 0.6 }];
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
      others.forEach((friend, index) => {
        // friends breathe, wave now and then, and turn their heads towards you when you come close
        friend.arms[1]!.rotation.z = Math.max(0, Math.sin(time * 0.8 + index * 2)) * 0.6;
        friend.root.position.y = Math.max(0, Math.sin(time * 2 + index)) * 0.025;
        const dx = position.x - friend.root.position.x;
        const dz = position.z - friend.root.position.z;
        if (Math.hypot(dx, dz) < 2.6) turnTo(friend.root, dx, dz, delta * 0.4);
      });

      const found = nearestStation(position.x, position.z);
      if (found !== near) { near = found; live.current.onNear(found); }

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
        if (!closeUp) {
          const solid = pushOut(bubi.position.x, bubi.position.z, OBSTACLES);
          bubi.position.x = solid.x;
          bubi.position.z = solid.z;
        }
        turnTo(bubi, gx, gz, delta);
      } else {
        // standing still, Bubi turns to face you; while chatting it faces the camera so you see its face
        const toX = time < chatting ? camera.position.x - bubi.position.x : position.x - bubi.position.x;
        const toZ = time < chatting ? camera.position.z - bubi.position.z : position.z - bubi.position.z;
        turnTo(bubi, toX, toZ, delta * 0.6);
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
        eye.copy(show.scene.eye);
        aim.copy(show.scene.aim);
        // dragging orbits the corner, the wheel moves closer or further
        const offset = eye.clone().sub(aim).multiplyScalar(zoom * (camera.aspect < 1 ? (closeUp?.key === "game" ? 2.25 : 1.75) : 1)).applyAxisAngle(camera.up, THREE.MathUtils.clamp(yaw, -1.2, 1.2));
        eye.copy(aim).add(offset);
      } else if (closeUp) {
        // fly in front of the corner; it sits left of centre so the panel has room on the right
        const side = camera.aspect > 1 ? 1.1 : 0;
        eye.set(closeUp.x * 0.7 + side, 2.7, closeUp.z + 4.6);
        aim.set(closeUp.x + side, 1.1, closeUp.z);
      } else {
        eye.set(focus.x + Math.sin(yaw) * 7 * narrow * zoom, 4.4 * narrow * zoom, focus.z + Math.cos(yaw) * 7 * narrow * zoom);
        aim.set(focus.x - Math.sin(yaw) * 0.8, 0.9, focus.z - Math.cos(yaw) * 0.8);
      }
      const glide = 1 - Math.exp(-delta * 4.5);
      camera.position.lerp(eye, glide);
      gazeAt.lerp(aim, glide);
      camera.lookAt(gazeAt);
      renderer.render(scene, camera);

      const width = element.clientWidth;
      const height = element.clientHeight;
      for (const item of tags) {
        const point = item.anchor().project(camera);
        item.element.style.transform = `translate(-50%, -100%) translate(${((point.x + 1) / 2) * width}px, ${((1 - point.y) / 2) * height}px)`;
        item.element.style.visibility = point.z < 1 ? "visible" : "hidden";
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      show?.scene.dispose();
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
    // rebuilt only when the member list changes; other props are read through `live`
  }, [friends.join("|")]);

  return (
    <div className="relative size-full overflow-hidden bg-secondary">
      <div className="size-full" ref={host} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" ref={labels} />
    </div>
  );
}
