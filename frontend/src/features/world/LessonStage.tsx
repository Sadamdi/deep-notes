// The lesson room: you sit at a desk, Bubi teaches at the front and the material is written on the 3D board.
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DoorOpen, Volume2, VolumeX } from "lucide-react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bubbles, pipeline, prefersCalm, rounded, tune } from "./look";
import { keyIdea } from "./lessonIdeas";
import { buildVisual, type VisualScene } from "./lessonVisuals";
import type { Animation, Emotion, ExplainPerformanceResponse, ExplainRequest, Visual } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { apply, buildBubi, wobble } from "@/components/shared/Bubi3D";
import { poseFor, REST, type Pose } from "@/components/shared/bubiPose";
import { api } from "@/lib/api";

type Style = ExplainRequest["style"];
type Source = { id: string; title: string };
type Board = { title: string; body: string; footer: string; narrow?: boolean };

const THEMES: Record<Style, { wall: number; floor: number; board: string; ink: string; label: string }> = {
  teacher: { wall: 0xcfe9e0, floor: 0xd9b37e, board: "#1e4f45", ink: "#eafff6", label: "Guru" },
  friend: { wall: 0xf6e2cf, floor: 0xc99b73, board: "#fffaf0", ink: "#163c49", label: "Teman" },
  coach: { wall: 0xd7defa, floor: 0x9db6c9, board: "#14343f", ink: "#ffe08a", label: "Pelatih" },
};

function drawBoard(canvas: HTMLCanvasElement, board: Board, style: Style, shown: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const theme = THEMES[style];
  context.fillStyle = theme.board;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = theme.ink;
  context.textBaseline = "top";
  context.font = "800 58px system-ui, sans-serif";
  context.fillText(board.title.slice(0, board.narrow ? 22 : 40), 44, 34);
  context.font = "500 36px system-ui, sans-serif";
  const limit = board.narrow ? canvas.width * 0.5 : canvas.width - 90;
  let row = "";
  let y = 130;
  // the text is written word by word, like chalk
  for (const word of board.body.slice(0, shown).split(/\s+/)) {
    const trial = row ? `${row} ${word}` : word;
    if (context.measureText(trial).width > limit && row) {
      context.fillText(row, 44, y);
      row = word;
      y += 46;
      if (y > canvas.height - 140) { row = "…"; break; }
    } else row = trial;
  }
  context.fillText(row, 44, y);
  context.font = "600 32px system-ui, sans-serif";
  context.globalAlpha = 0.75;
  context.fillText(board.footer.slice(0, board.narrow ? 36 : 70), 44, canvas.height - 58);
  context.globalAlpha = 1;
}

export default function LessonStage({ notebookId, sources, initialSourceId, onLeave }: { notebookId: string; sources: Source[]; initialSourceId?: string; onLeave: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [style, setStyle] = useState<Style>("teacher");
  const [sourceId, setSourceId] = useState(initialSourceId ?? "");
  const [question, setQuestion] = useState("");
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState(false);
  const source = sources.find((item) => item.id === sourceId);
  const explain = useMutation({
    mutationFn: () => api<ExplainPerformanceResponse>(`/notebooks/${notebookId}/companion/explain`, { method: "POST", body: JSON.stringify({ question: question.trim().length >= 3 ? question.trim() : source ? `Ajarkan isi "${source.title.slice(0, 200)}" dari yang paling dasar.` : "Ajarkan ide utama materi workspace ini dari yang paling dasar.", style, ...(sourceId ? { sourceIds: [sourceId] } : {}) }) }),
    onSuccess: () => setStep(0),
  });
  const lesson = explain.data?.performance;
  const beat = lesson?.beats[step];
  const citation = beat && beat.citation !== null ? lesson?.citations[beat.citation] : undefined;
  const board: Board = explain.isPending ? { title: "Sebentar ya…", body: "Aku baca materimu dulu.", footer: "" }
    : explain.isError ? { title: "Ups", body: explain.error.message, footer: "Coba tanyakan lagi." }
    : beat ? { title: `Bagian ${step + 1} dari ${lesson!.beats.length}`, body: beat.say, footer: citation ? `Sumber: ${citation.sourceTitle}${citation.page ? ` hlm. ${citation.page}` : ""}` : "" }
    : { title: "Selamat datang di kelas!", body: "Pilih materi dan gaya mengajarku, lalu tekan Mulai belajar.", footer: source?.title ?? "Semua materi workspace" };
  const ideas = lesson ? lesson.beats.slice(0, step + 1).map((item) => ({ text: item.visual?.title?.trim() || keyIdea(item.say), page: item.citation !== null ? lesson.citations[item.citation]?.page ?? null : null })) : [];
  // the AI's visual tool for this step (greetings and closing questions usually have none)
  const visual: Visual | null = beat?.visual ?? null;
  if (visual && style !== "friend") board.narrow = true;
  const live = useRef<{ board: Board; style: Style; animation: Animation; emotion: Emotion; speaking: boolean; changed: number; lessonId: string; ideas: { text: string; page: number | null }[]; step: number; visual: Visual | null; visualKey: string }>({ board, style, animation: "wave", emotion: "senang", speaking: false, changed: 0, lessonId: "", ideas: [], step: 0, visual: null, visualKey: "" });
  const key = `${board.title}|${board.body}|${style}|${board.narrow ? 1 : 0}`;
  live.current.board = board;
  live.current.style = style;
  live.current.animation = explain.isPending ? "think" : beat?.animation ?? "wave";
  live.current.emotion = beat?.emotion ?? "senang";
  live.current.speaking = Boolean(beat);
  live.current.lessonId = lesson?.id ?? "";
  live.current.ideas = ideas;
  live.current.step = step;
  live.current.visual = visual;
  live.current.visualKey = visual ? `${lesson?.id}:${step}:${JSON.stringify(visual)}` : "";
  useEffect(() => { live.current.changed = performance.now() / 1000; }, [key]);

  useEffect(() => { const timer = window.setTimeout(() => setLoading(false), 1300); return () => window.clearTimeout(timer); }, []);

  useEffect(() => {
    if (!voice || !beat || !("speechSynthesis" in window)) return;
    const speech = new SpeechSynthesisUtterance(beat.say);
    speech.lang = "id-ID";
    speech.pitch = 1.25;
    window.speechSynthesis.speak(speech);
    return () => window.speechSynthesis.cancel();
  }, [voice, beat?.say]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    tune(renderer);
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let shadowTick = false;
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0xdcefff, 0x86684a, 1.1));
    const sun = new THREE.DirectionalLight(0xffe2b8, 2.7);
    sun.position.set(3.5, 7, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(window.innerWidth < 700 ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 2, far: 18 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    scene.add(sun);

    const add = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const wall = add(12, 5, 0.2, THEMES.teacher.wall, 0, 2.5, -3.2);
    const floor = add(12, 0.2, 9, THEMES.teacher.floor, 0, -0.1, 0.8);
    for (const x of [-5.9, 5.9]) add(0.2, 5, 9, 0xbfdcd2, x, 2.5, 0.8);
    add(5.5, 3.1, 0.12, 0xa97b46, 0.5, 2.35, -3.02);
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 576;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const slate = new THREE.Mesh(new THREE.PlaneGeometry(5.25, 2.9), new THREE.MeshBasicMaterial({ map }));
    slate.position.set(0.5, 2.35, -2.94);
    scene.add(slate);

    // desks, with you sitting at the front one
    const desks = new THREE.Group();
    scene.add(desks);
    for (const [x, z] of [[-1.55, 1.6], [1.0, 1.75], [3.0, 1.75], [-0.3, 3.35], [2.2, 3.35]] as const) {
      desks.add(rounded(1.3, 0.09, 0.7, 0xc8975f, x, 0.82, z, 0.035));
      for (const dx of [-0.55, 0.55]) desks.add(rounded(0.09, 0.8, 0.09, 0x8a6239, x + dx, 0.4, z, 0.03));
      desks.add(rounded(0.5, 0.04, 0.34, 0xfffdf2, x - 0.2, 0.89, z, 0.015));
    }
    // studying with a friend: a round table between you and Bubi, with a glowing hologram plate in the middle
    const table = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xc8975f, roughness: 0.55 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 48), wood);
    top.position.y = 0.8;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.78, 16), new THREE.MeshStandardMaterial({ color: 0x8a6239 }));
    leg.position.y = 0.39;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x8a6239 }));
    foot.position.y = 0.025;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.025, 40), new THREE.MeshStandardMaterial({ color: 0x163b4a, emissive: 0x7ff5d8, emissiveIntensity: 0.9 }));
    plate.position.y = 0.85;
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 8, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7ff5d8, emissiveIntensity: 2 }));
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.865;
    const stool = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 28), new THREE.MeshStandardMaterial({ color: 0xff7466, roughness: 0.5 }));
    seat.position.y = 0.86;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.84, 12), new THREE.MeshStandardMaterial({ color: 0x8a6239 }));
    post.position.y = 0.42;
    stool.add(seat, post);
    stool.position.set(0.3, 0, -1.55);
    table.add(top, leg, foot, plate, glowRing, stool);
    table.position.set(0.05, 0, 0.75);
    table.scale.setScalar(0.001);
    scene.add(table);
    // the visual tool of the current step
    const stage = new THREE.Group();
    scene.add(stage);
    let shownVisual: { scene: VisualScene; key: string; born: number } | null = null;
    const lastTeacher = new THREE.Vector3();
    const student = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xf2c9a0 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x25b8a8 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), skin);
    head.position.y = 1.42;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: 0x2d2220 }));
    hair.position.y = 1.44;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.3, 6, 16), shirt);
    torso.position.y = 0.92;
    student.add(head, hair, torso);
    add(0.6, 0.08, 0.5, 0x8a6239, 0, 0.55, 0.05, student);
    add(0.6, 0.6, 0.08, 0x8a6239, 0, 0.9, 0.34, student);
    student.position.set(-1.55, 0, 2.35);
    student.rotation.y = 0.28;
    scene.add(student);

    const rig = buildBubi();
    const teacher = new THREE.Group();
    rig.root.position.y = 1.2;
    teacher.add(rig.root);
    teacher.position.set(-2.9, 0, -1.6);
    teacher.rotation.y = 0.5;
    scene.add(teacher);

    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object === slate) return;
      object.castShadow = object !== floor && object !== wall;
      object.receiveShadow = true;
    });

    // --- the idea tower: one block per lesson step, built next to the board
    const tower = new THREE.Group();
    scene.add(tower);
    const palette = ["#25b7a7", "#a796f2", "#ffd166", "#ff7466", "#4a90d9", "#7ab55c"];
    type Block = { body: THREE.Group; born: number; from: THREE.Vector3; to: THREE.Vector3; link: THREE.Mesh | null; burst: THREE.Points; index: number };
    const blocks: Block[] = [];
    let builtFor = "";
    let reach = 0;
    let cozy = 0;
    let pointUntil = 0;
    let pointAt = new THREE.Vector3();
    const slot = (index: number) => new THREE.Vector3(3.95 + (index % 2 ? 0.22 : -0.22), 0.72 + index * 0.52, -1.1 + (index % 2) * 0.12);
    const ideaFace = (text: string, page: number | null, index: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 252;
      const context = canvas.getContext("2d");
      if (context) {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, 600, 252);
        context.fillStyle = palette[index % palette.length]!;
        context.beginPath();
        context.arc(60, 126, 40, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#ffffff";
        context.font = "800 44px system-ui, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(String(index + 1), 60, 128);
        context.textAlign = "left";
        context.textBaseline = "top";
        context.fillStyle = "#163b4a";
        context.font = "800 44px system-ui, sans-serif";
        let row = "";
        let y = 40;
        for (const word of text.split(/\s+/)) {
          const trial = row ? `${row} ${word}` : word;
          if (context.measureText(trial).width > 470 && row) { context.fillText(row, 118, y); row = word; y += 52; if (y > 160) break; } else row = trial;
        }
        context.fillText(row, 118, y);
        if (page) { context.font = "600 26px system-ui, sans-serif"; context.fillStyle = "#58727b"; context.fillText(`hlm. ${page}`, 470, 206); }
      }
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      return map;
    };
    const sparkle = () => {
      const count = 28;
      const geometry = new THREE.BufferGeometry();
      const spread = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        spread.set([Math.cos(angle) * (0.6 + (i % 3) * 0.2), Math.sin(angle) * (0.6 + (i % 4) * 0.15), ((i % 5) - 2) * 0.1], i * 3);
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geometry.userData.spread = spread;
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xfff1a8, size: 0.06, transparent: true, opacity: 0, depthWrite: false }));
      return points;
    };
    const clearTower = () => {
      for (const block of blocks) {
        block.body.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const surface = object.material as THREE.MeshStandardMaterial; surface.map?.dispose(); surface.dispose(); } });
        block.link?.geometry.dispose();
        block.burst.geometry.dispose();
        (block.burst.material as THREE.Material).dispose();
      }
      blocks.length = 0;
      tower.clear();
    };
    const addBlock = (index: number, text: string, page: number | null, time: number) => {
      const body = new THREE.Group();
      const slab = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.46, 0.1, 3, 0.05), new THREE.MeshStandardMaterial({ color: palette[index % palette.length]!, roughness: 0.45 }));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.4), new THREE.MeshStandardMaterial({ map: ideaFace(text, page, index), roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0, emissiveMap: null }));
      face.position.z = 0.065;
      slab.castShadow = true;
      body.add(slab, face);
      body.rotation.y = -0.35;
      const from = teacher.position.clone().add(new THREE.Vector3(0.3, 1.9, 0.2));
      body.position.copy(from);
      body.scale.setScalar(0.01);
      tower.add(body);
      let link: THREE.Mesh | null = null;
      if (index > 0) {
        link = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 10), new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffd166, emissiveIntensity: 0.6 }));
        link.visible = false;
        tower.add(link);
      }
      const burst = sparkle();
      tower.add(burst);
      blocks.push({ body, born: time, from, to: slot(index), link, burst, index });
      pointUntil = time + 1.6;
      pointAt = slot(index);
    };

    const air = bubbles(40, 5.2, 3.5, 4.2);
    air.points.position.z = 0.8;
    scene.add(air.points);
    const calm = prefersCalm();
    const look = pipeline(renderer, scene, camera);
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

    // drag to look around the classroom
    let yaw = 0;
    let drag: number | null = null;
    const press = (event: PointerEvent) => { drag = event.clientX; };
    const move = (event: PointerEvent) => { if (drag === null) return; yaw = THREE.MathUtils.clamp(yaw - (event.clientX - drag) * 0.004, -1.1, 1.1); drag = event.clientX; };
    const release = () => { drag = null; };
    renderer.domElement.addEventListener("pointerdown", press);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);

    const pose: Pose = { ...REST };
    const start = performance.now() / 1000;
    let last = performance.now();
    let drawn = "";
    renderer.setAnimationLoop((now: number) => {
      const delta = Math.min(0.1, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const state = live.current;
      const theme = THEMES[state.style];
      (wall.material as THREE.MeshStandardMaterial).color.setHex(theme.wall);
      (floor.material as THREE.MeshStandardMaterial).color.setHex(theme.floor);
      const since = time - state.changed;
      const shown = Math.floor(since * 70);
      const stamp = `${state.board.title}|${state.board.body}|${state.style}|${state.board.narrow ? 1 : 0}|${Math.min(shown, state.board.body.length)}`;
      if (stamp !== drawn) { drawBoard(canvas, state.board, state.style, shown); map.needsUpdate = true; drawn = stamp; }

      // the teacher stands by the board; a friend sits across the round table; a coach paces
      const friendly = state.style === "friend";
      const spot = friendly ? { x: 0.35, z: -0.8, turn: 0.15 } : state.style === "coach" ? { x: -2.7 + Math.sin(time * 0.8) * 0.7, z: -1.2, turn: 0.4 } : { x: -2.45, z: -1.05, turn: 0.45 };
      table.scale.setScalar(Math.max(0.001, THREE.MathUtils.damp(table.scale.x, friendly ? 1 : 0.001, 5, delta)));
      table.visible = table.scale.x > 0.01;
      desks.visible = !friendly || table.scale.x < 0.5;
      glowRing.scale.setScalar(1 + Math.sin(time * 2.4) * 0.06);
      if (camera.aspect < 1) spot.x = spot.x * 0.42 - 0.1;
      teacher.position.x = THREE.MathUtils.damp(teacher.position.x, spot.x, 3, delta);
      teacher.position.z = THREE.MathUtils.damp(teacher.position.z, spot.z, 3, delta);
      const facing = friendly ? Math.atan2(camera.position.x - teacher.position.x, camera.position.z - teacher.position.z) : spot.turn;
      if (time >= pointUntil) teacher.rotation.y = THREE.MathUtils.damp(teacher.rotation.y, facing, 4, delta);
      // you sit at the table beside Bubi as a friend, at your desk as a pupil
      const seatAt = friendly ? { x: -1.05, z: 1.45, turn: Math.atan2(-1.1, 0.7) } : { x: -1.55, z: 2.35, turn: 0.28 };
      student.position.x = THREE.MathUtils.damp(student.position.x, seatAt.x, 3, delta);
      student.position.z = THREE.MathUtils.damp(student.position.z, seatAt.z, 3, delta);
      student.rotation.y = THREE.MathUtils.damp(student.rotation.y, seatAt.turn, 3, delta);
      // walking legs when Bubi crosses the room; sitting lower on the stool as a friend
      const pace = teacher.position.distanceTo(lastTeacher) / Math.max(delta, 0.001);
      lastTeacher.copy(teacher.position);
      const seated = friendly && Math.hypot(teacher.position.x - spot.x, teacher.position.z - spot.z) < 0.25;

      // the AI's visual tool: swap when the step changes, then play it on the board or above the table
      if (state.visualKey !== (shownVisual?.key ?? "")) {
        shownVisual?.scene.dispose();
        shownVisual = null;
        if (state.visual) {
          const built = buildVisual(state.visual);
          stage.add(built.group);
          shownVisual = { scene: built, key: state.visualKey, born: time };
          if (!friendly) { pointUntil = time + 1.6; pointAt = new THREE.Vector3(1.85, 2.2, -2.7); }
        }
      }
      shownVisual?.scene.update(time - shownVisual.born);
      const stageAt = friendly ? new THREE.Vector3(-0.35, 1.9, 0.6) : new THREE.Vector3(1.85, 2.2, -2.72);
      stage.position.lerp(stageAt, 1 - Math.exp(-delta * 6));
      stage.scale.setScalar(THREE.MathUtils.damp(stage.scale.x || 1, friendly ? 0.62 : 0.95, 6, delta));
      stage.rotation.x = THREE.MathUtils.damp(stage.rotation.x, friendly ? -0.12 : 0, 6, delta);
      // the hologram turns to face you across the table
      stage.rotation.y = THREE.MathUtils.damp(stage.rotation.y, friendly ? Math.atan2(camera.position.x - stage.position.x, camera.position.z - stage.position.z) : 0, 4, delta);
      if (state.lessonId !== builtFor) { clearTower(); builtFor = state.lessonId; }
      while (blocks.length < state.ideas.length) {
        const idea = state.ideas[blocks.length]!;
        addBlock(blocks.length, idea.text, idea.page, time + blocks.length * 0.05);
      }
      tower.visible = camera.aspect >= 1 && !friendly;
      for (const block of blocks) {
        const flight = Math.min(1, Math.max(0, (time - block.born) / 0.85));
        const eased = 1 - Math.pow(1 - flight, 3);
        const settle = flight < 1 ? 0 : Math.min(1, (time - block.born - 0.85) / 0.5);
        const pop = flight < 1 ? 0.25 + eased * 0.85 : 1.1 - 0.1 * settle;
        const current = block.index === state.step;
        block.body.position.lerpVectors(block.from, block.to, eased);
        block.body.position.y += Math.sin(eased * Math.PI) * 0.7 + (flight >= 1 ? Math.sin(time * 1.6 + block.index) * 0.025 : 0);
        block.body.scale.setScalar(pop * (current ? 1.08 : 0.94));
        block.body.rotation.y = Math.atan2(camera.position.x - block.body.position.x, camera.position.z - block.body.position.z) * 0.85 + (1 - eased) * 2.4;
        const face = block.body.children[1] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
        face.material.emissiveIntensity = THREE.MathUtils.damp(face.material.emissiveIntensity, current ? 0.18 : 0, 6, delta);
        // the link to the previous block grows once this one has landed
        if (block.link) {
          const previous = blocks[block.index - 1]!.body.position;
          const grow = Math.min(1, Math.max(0, (time - block.born - 0.8) / 0.45));
          block.link.visible = grow > 0;
          const end = previous.clone().lerp(block.body.position, grow);
          block.link.position.copy(previous).add(end).multiplyScalar(0.5);
          block.link.scale.set(1, Math.max(0.001, previous.distanceTo(end)), 1);
          block.link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(previous).normalize());
        }
        // a short burst of sparkles where the block lands
        const glitter = (time - block.born - 0.8) / 0.7;
        const dots = block.burst.material as THREE.PointsMaterial;
        dots.opacity = glitter > 0 && glitter < 1 ? 1 - glitter : 0;
        if (glitter > 0 && glitter < 1) {
          const spread = block.burst.geometry.userData.spread as Float32Array;
          const positions = block.burst.geometry.attributes.position!.array as Float32Array;
          for (let i = 0; i < positions.length; i += 3) {
            positions[i] = block.to.x + spread[i]! * glitter * 0.9;
            positions[i + 1] = block.to.y + spread[i + 1]! * glitter * 0.9;
            positions[i + 2] = block.to.z + 0.1 + spread[i + 2]!;
          }
          block.burst.geometry.attributes.position!.needsUpdate = true;
        }
      }
      const pointing = time < pointUntil && tower.visible;
      if (pointing) teacher.rotation.y = THREE.MathUtils.damp(teacher.rotation.y, Math.atan2(pointAt.x - teacher.position.x, pointAt.z - teacher.position.z), 6, delta);
      const strolling = pace > 0.35 && !seated;
      const wanted = strolling
        ? { ...poseFor("idle", 0, time), step: Math.sin(time * 9) * 0.75, lift: Math.abs(Math.sin(time * 9)) * 0.14, sway: Math.sin(time * 9) * 0.12, lean: 0.12, leftForward: Math.sin(time * 9) * 0.7, rightForward: -Math.sin(time * 9) * 0.7 }
        : pointing ? poseFor("point_right", 1.6 - (pointUntil - time), time) : poseFor(state.animation, since % 3.4, time);
      for (const part of Object.keys(pose) as (keyof Pose)[]) pose[part] = THREE.MathUtils.damp(pose[part], wanted[part], 10, delta);
      apply(rig, { ...pose, slide: 0 });
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, seated ? 1.95 : 1.2, 6, delta);
      teacher.scale.setScalar(THREE.MathUtils.damp(teacher.scale.x, friendly ? 0.68 : 0.84, 4, delta));
      wobble(rig, time, state.speaking ? 0.02 : 0);
      const talking = state.speaking && shown < state.board.body.length + 40;
      rig.mouth.visible = talking;
      rig.smile.visible = !talking;
      rig.mouth.scale.set(1, 0.3 + Math.abs(Math.sin(time * 11)), 0.5);
      head.position.y = 1.42 + Math.sin(time * 1.6) * 0.012;

      // walk in: the camera glides from the door to behind your chair
      const enter = 1 - Math.pow(1 - Math.min(1, Math.max(0, time - start - 1.1) / 2), 3);
      const distance = camera.aspect < 1 ? 8.6 : 5.6;
      const eye = new THREE.Vector3(Math.sin(yaw) * distance + 0.2, 3.05, Math.cos(yaw) * distance + 0.4);
      cozy = THREE.MathUtils.damp(cozy, friendly ? 1 : 0, 3, delta);
      eye.lerp(new THREE.Vector3(1.7 + Math.sin(yaw) * 2.2, 2.55, 4.9 - Math.abs(Math.sin(yaw)) * 0.8), cozy);
      camera.position.lerpVectors(new THREE.Vector3(5, 3.6, 6), eye, enter);
      // with a lesson on, the view slides right so the idea tower is in frame
      reach = THREE.MathUtils.damp(reach, camera.aspect >= 1 && !friendly ? 0.75 : 0, 2.5, delta);
      camera.position.x += reach;
      camera.lookAt(reach * (1 - cozy) - 0.1 * cozy, 1.75 - 0.45 * cozy, -1.6 + 1.75 * cozy);
      if (!calm) air.update(delta, time);
      // shadows are redrawn every other frame; the figures move slowly enough that it does not show
      shadowTick = !shadowTick;
      renderer.shadowMap.needsUpdate = shadowTick;
      look.render();
    });

    return () => {
      renderer.setAnimationLoop(null);
      clearTower();
      shownVisual?.scene.dispose();
      look.dispose();
      air.dispose();
      renderer.domElement.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      sizes?.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        (Array.isArray(object.material) ? object.material : [object.material]).forEach((item) => item.dispose());
      });
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  const hud = "rounded-full border-2 border-white/70 bg-navy/90 text-white shadow-lg hover:bg-navy";
  return (
    <section aria-label="Kelas 3D bersama Bubi" className="fixed inset-0 z-[60] bg-navy">
      <div className="size-full" ref={host} />
      <p className="sr-only" aria-live="polite">{board.title}. {board.body}</p>
      {loading && <div className="world-loading world-loading--warm absolute inset-0 z-10 grid place-items-center text-navy" role="status"><p className="text-lg font-bold">Memasuki kelas…</p></div>}
      <Button className={`absolute left-3 top-3 ${hud}`} onClick={onLeave} size="sm" type="button"><DoorOpen aria-hidden="true" />Keluar kelas</Button>
      <div className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
        {lesson && (
          <div className="flex items-center gap-2">
            <Button className={hud} disabled={step === 0} onClick={() => setStep(step - 1)} size="sm" type="button">Mundur</Button>
            <Button className={hud} disabled={step >= lesson.beats.length - 1} onClick={() => setStep(step + 1)} size="sm" type="button">Lanjut</Button>
            <Button aria-label={voice ? "Matikan suara Bubi" : "Nyalakan suara Bubi"} aria-pressed={voice} className={hud} onClick={() => setVoice(!voice)} size="icon" type="button">{voice ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</Button>
          </div>
        )}
        <form className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-2 rounded-3xl bg-navy/75 p-2 backdrop-blur" onSubmit={(event) => { event.preventDefault(); explain.mutate(); }}>
          <div aria-label="Gaya mengajar" className="flex gap-1" role="group">{(Object.keys(THEMES) as Style[]).map((item) => <Button aria-pressed={style === item} key={item} onClick={() => setStyle(item)} size="sm" type="button" variant={style === item ? "secondary" : "outline"}>{THEMES[item].label}</Button>)}</div>
          <select aria-label="Materi" className="h-9 min-w-0 max-w-56 rounded-xl border bg-background px-2 text-sm text-foreground" onChange={(event) => setSourceId(event.target.value)} value={sourceId}>
            <option value="">Semua materi</option>
            {sources.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <input aria-label="Pertanyaan" className="h-9 min-w-40 flex-1 rounded-xl border bg-background px-3 text-sm text-foreground" maxLength={1000} onChange={(event) => setQuestion(event.target.value)} placeholder="Tanya apa saja (boleh kosong)" value={question} />
          <Button disabled={explain.isPending} size="sm" type="submit">{lesson ? "Tanya lagi" : "Mulai belajar"}</Button>
        </form>
      </div>
    </section>
  );
}
