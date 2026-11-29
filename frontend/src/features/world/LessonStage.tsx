// The lesson room: you sit at a desk, Bubi teaches at the front and the material is written on the 3D board.
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DoorOpen, Volume2, VolumeX } from "lucide-react";
import * as THREE from "three";
import type { Animation, Emotion, ExplainPerformanceResponse, ExplainRequest } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { apply, buildBubi, wobble } from "@/components/shared/Bubi3D";
import { poseFor, REST, type Pose } from "@/components/shared/bubiPose";
import { api } from "@/lib/api";

type Style = ExplainRequest["style"];
type Source = { id: string; title: string };
type Board = { title: string; body: string; footer: string };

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
  context.fillText(board.title.slice(0, 40), 44, 34);
  context.font = "500 36px system-ui, sans-serif";
  let row = "";
  let y = 130;
  // the text is written word by word, like chalk
  for (const word of board.body.slice(0, shown).split(/\s+/)) {
    const trial = row ? `${row} ${word}` : word;
    if (context.measureText(trial).width > canvas.width - 90 && row) {
      context.fillText(row, 44, y);
      row = word;
      y += 46;
      if (y > canvas.height - 140) { row = "…"; break; }
    } else row = trial;
  }
  context.fillText(row, 44, y);
  context.font = "600 32px system-ui, sans-serif";
  context.globalAlpha = 0.75;
  context.fillText(board.footer.slice(0, 70), 44, canvas.height - 58);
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
  const live = useRef<{ board: Board; style: Style; animation: Animation; emotion: Emotion; speaking: boolean; changed: number }>({ board, style, animation: "wave", emotion: "senang", speaking: false, changed: 0 });
  const key = `${board.title}|${board.body}|${style}`;
  live.current.board = board;
  live.current.style = style;
  live.current.animation = explain.isPending ? "think" : beat?.animation ?? "wave";
  live.current.emotion = beat?.emotion ?? "senang";
  live.current.speaking = Boolean(beat);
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
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8d7357, 1.55));
    const sun = new THREE.DirectionalLight(0xffe9c8, 2.1);
    sun.position.set(3.5, 7, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(window.innerWidth < 700 ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 2, far: 18 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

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
    for (const [x, z] of [[-0.2, 1.5], [-2.6, 1.7], [2.6, 1.7], [-1.6, 3.2], [1.6, 3.2]] as const) {
      add(1.3, 0.09, 0.7, 0xc8975f, x, 0.82, z);
      for (const dx of [-0.55, 0.55]) add(0.09, 0.8, 0.09, 0x8a6239, x + dx, 0.4, z);
      add(0.5, 0.04, 0.34, 0xfffdf2, x - 0.2, 0.89, z);
    }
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
    student.position.set(-0.2, 0, 2.15);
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
      const stamp = `${state.board.title}|${state.board.body}|${state.style}|${Math.min(shown, state.board.body.length)}`;
      if (stamp !== drawn) { drawBoard(canvas, state.board, state.style, shown); map.needsUpdate = true; drawn = stamp; }

      // the teacher stands by the board; a friend sits next to you; a coach paces
      const spot = state.style === "friend" ? { x: -2.4, z: 0.2, turn: 0.9 } : state.style === "coach" ? { x: -2.7 + Math.sin(time * 0.8) * 0.7, z: -1.2, turn: 0.4 } : { x: -2.9, z: -1.6, turn: 0.5 };
      if (camera.aspect < 1) spot.x = spot.x * 0.42 - 0.1;
      teacher.position.x = THREE.MathUtils.damp(teacher.position.x, spot.x, 3, delta);
      teacher.position.z = THREE.MathUtils.damp(teacher.position.z, spot.z, 3, delta);
      teacher.rotation.y = THREE.MathUtils.damp(teacher.rotation.y, spot.turn, 4, delta);
      const wanted = poseFor(state.animation, since % 3.4, time);
      for (const part of Object.keys(pose) as (keyof Pose)[]) pose[part] = THREE.MathUtils.damp(pose[part], wanted[part], 10, delta);
      apply(rig, { ...pose, slide: 0 });
      rig.root.position.y = 1.2;
      wobble(rig, time, state.speaking ? 0.02 : 0);
      const talking = state.speaking && shown < state.board.body.length + 40;
      rig.mouth.visible = talking;
      rig.smile.visible = !talking;
      rig.mouth.scale.set(1, 0.3 + Math.abs(Math.sin(time * 11)), 0.5);
      head.position.y = 1.42 + Math.sin(time * 1.6) * 0.012;

      // walk in: the camera glides from the door to behind your chair
      const enter = 1 - Math.pow(1 - Math.min(1, Math.max(0, time - start - 1.1) / 2), 3);
      const distance = camera.aspect < 1 ? 8.6 : 5.6;
      const eye = new THREE.Vector3(Math.sin(yaw) * distance + 0.2, 2.75, Math.cos(yaw) * distance - 0.4);
      camera.position.lerpVectors(new THREE.Vector3(5, 3.6, 6), eye, enter);
      camera.lookAt(0, 1.75, -1.6);
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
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
      {loading && <div className="world-loading absolute inset-0 z-10 grid place-items-center bg-navy text-white" role="status"><p className="text-lg font-bold">Memasuki kelas…</p></div>}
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
