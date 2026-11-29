"""Semifinal video: real footage of the LOCAL app, composed in EffectCraft (ArtCraft suite) with an English AI
narration (Gemini speech, see tts_narration.py; disclose it), burned-in subtitles and a generated music bed.
Scene lengths follow the narration. Member photos are optional: <photos>/<name>-foto.jpg (adam, maul, ulin, alya).

Needs the local backend (:4000) and frontend (:5173), Python (numpy, Playwright), ffmpeg, EffectCraft and the local
test accounts in docs/local/TESTING_ACCOUNTS.local.md. Run from the repo root:

    python agents/tools/make_demo_video.py <output.mp4> [--work DIR] [--reuse-footage] [--preview] [--voice NAME] [--photos DIR] [--logo DIR]

--preview renders one still per scene instead of the film. The EffectCraft project (film.ecproj) stays in the work
folder, so it can be opened and edited in the EffectCraft app.
"""
import argparse
import json
import math
import pathlib
import re
import subprocess
import sys
import tempfile
import textwrap
import wave

import numpy as np
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import tts_narration  # noqa: E402

APP = "http://localhost:5173"
EC = r"C:\Program Files\ArtCraft\EffectCraft\effectcraft-cli.exe"
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--work", default=str(pathlib.Path(tempfile.gettempdir()) / "deepnotes-film"))
ap.add_argument("--reuse-footage", action="store_true")
ap.add_argument("--preview", action="store_true")
ap.add_argument("--voice", default="Charon")
ap.add_argument("--photos")
ap.add_argument("--logo", required=True, help="folder written by make_logo.py")
args = ap.parse_args()
OUT = pathlib.Path(args.out).resolve()
WORK = pathlib.Path(args.work).resolve()
SHOTS = WORK / "shots"
SHOTS.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- the script of the film
NARRATION = {
    "hook": "Your exam is next week. Your notes are everywhere. And can you trust what the AI just told you?",
    "title": "Meet Deep Notes, a shared AI notebook for student study groups, for Smarter Campus and Learning.",
    "crew": "We are team Aku Nak Menang Hackathon. Adam leads as project manager and builds the backend. Maul and Ulin build and test the frontend. And Alya creates the design and animation.",
    "problem": "Study groups keep slides, PDFs and chats in different places. In our small survey, all six students check AI answers against their lecture slides.",
    "home": "In Deep Notes, a group shares one notebook for each course, and everyone adds sources.",
    "ask": "Ask a question. Bubi, the study companion, answers only from those sources, and shows where the answer came from. If it is not there, Bubi says so.",
    "map": "A concept map shows how the topics connect.",
    "class": "In the 3D study room, walk with Bubi, step through a door, and pick how to learn.",
    "game": "The same notes become games, with scores and explanations.",
    "team": "The group board shows who contributed, and which topics are still weak.",
    "discuss": "Members can discuss, and keep notes beside their sources.",
    "status": "Today, notebooks, cited answers, quizzes, games and the group board work. Live play with several people, and audio transcription, still need testing. Password recovery and voice input are not ready.",
    "end": "Next, a trial with students, and fixes from their feedback. Deep Notes. Learn together, and check every answer at its source.",
}
SCENES = [
    {"id": "hook", "dur": 8},
    {"id": "title", "dur": 7},
    {"id": "crew", "dur": 10},
    {"id": "problem", "dur": 11, "eyebrow": "THE PROBLEM", "head": "Study groups lose\ntrack of what is true.",
     "lines": ["Materials are scattered: slides, PDFs, chats, private notes", "AI answers are hard to check against the lecture material",
               "Pilot survey (6 students): all use AI and check it against slides", "4 of 6 repeat work or do not know who did what"],
     "foot": "Users: university study groups of 3 to 5 students. Small early survey, not representative."},
    {"id": "home", "dur": 8, "eyebrow": "OUR SOLUTION", "head": "One shared\nnotebook.", "sub": "A group keeps one notebook per\ncourse. Invite members, add\nsources together."},
    {"id": "ask", "dur": 14, "eyebrow": "ASK", "head": "Answers from\nyour sources.", "sub": "Ask anything. Bubi answers only\nfrom the group's material and\nshows where it came from."},
    {"id": "map", "dur": 7, "eyebrow": "SEE IT", "head": "A concept map\nfor each source.", "sub": "Topics and how they connect,\nlinked back to the pages."},
    {"id": "class", "dur": 10, "eyebrow": "LEARN WITH BUBI", "head": "A study room\nyou can walk in.", "sub": "Walk with Bubi between sources,\ngames and group work."},
    {"id": "game", "dur": 12, "eyebrow": "PRACTICE", "head": "Games made from\nthe same notes.", "sub": "Solo, duel, or group rounds,\nscored with explanations.\n\nScripted demo answers."},
    {"id": "team", "dur": 7, "eyebrow": "TOGETHER", "head": "Everyone's work\nis visible.", "sub": "Contributions, quiz progress,\nweak topics and tasks."},
    {"id": "discuss", "dur": 9, "eyebrow": "DISCUSS", "head": "Notes and talk\nin one place.", "sub": "Members discuss next to their\nsources and keep notes\nlinked to pages."},
    {"id": "status", "dur": 15},
    {"id": "end", "dur": 6},
]
APP_SCENES = ["home", "ask", "map", "class", "game", "team", "discuss"]
DUR = {s["id"]: s["dur"] for s in SCENES}


def ffmpeg(*a):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *a], check=True)


def seconds_of(path):
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


# ---------------------------------------------------------------- narration: one file per scene, cached
LIMIT = 117.0  # the handbook allows 120 seconds


def narrate():
    folder = WORK / f"voice-{args.voice}"
    folder.mkdir(exist_ok=True)
    pads = {}
    for scene in SCENES:
        name, line = scene["id"], NARRATION[scene["id"]]
        spoken, note = folder / f"{name}.spoken.wav", folder / f"{name}.txt"
        if not (spoken.exists() and note.exists() and note.read_text(encoding="utf-8") == line):
            _, pcm = tts_narration.speak(line, args.voice, tts_narration.STYLE)
            raw = folder / f"{name}.raw.wav"
            with wave.open(str(raw), "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(24000)
                w.writeframes(pcm)
            # trim silence at both ends, then bring every line to the same loudness
            trim = "silenceremove=start_periods=1:start_threshold=-50dB"
            ffmpeg("-i", str(raw), "-af", f"{trim},areverse,{trim},areverse,loudnorm=I=-16:TP=-1.5", "-ar", str(SR), "-ac", "1", str(spoken))
            # normal speech is 2 to 3 words a second; a much longer take is a model glitch
            if seconds_of(spoken) > len(line.split()) / 1.6 + 3:
                spoken.unlink()
                raise SystemExit(f"narration for '{name}' came out too long; run again")
            note.write_text(line, encoding="utf-8")
            print("voice", name, f"{seconds_of(spoken):.1f} s", flush=True)
        pads[name] = (0.7, 1.4) if name in ("crew", "status", "end") else (0.4, 0.4)
    speech = sum(seconds_of(folder / f"{n}.spoken.wav") for n in pads)
    spare = LIMIT - sum(a + b for a, b in pads.values()) - 0.1 * len(pads)
    tempo = max(1.0, speech / spare)  # a slow voice is sped up (pitch kept) so the film fits the limit
    assert tempo <= 1.25, f"narration far too long: tempo {tempo:.2f}"
    for scene in SCENES:
        name = scene["id"]
        final = folder / f"{name}.wav"
        ffmpeg("-i", str(folder / f"{name}.spoken.wav"), "-af", f"atempo={tempo:.4f}", str(final))
        length = seconds_of(final)
        lead, tail = pads[name]
        scene["dur"] = DUR[name] = math.ceil((lead + length + tail) * 10) / 10
        scene["voice_at"] = lead
        scene["captions"] = captions(NARRATION[name], lead, length)
    print(f"voice {args.voice}: tempo {tempo:.3f}, total {sum(DUR.values()):.1f} s")
    assert sum(DUR.values()) <= 119, "longer than the 2 minute limit"


def captions(line, start, length):
    chunks = []
    for sentence in re.split(r"(?<=[.?!])\s+", line):
        chunks += textwrap.wrap(sentence, 68)
    total = sum(len(c) for c in chunks)
    cues, at = [], start
    for chunk in chunks:
        step = length * len(chunk) / total
        cues.append([round(at, 2), round(at + step, 2), chunk])
        at += step
    return cues


def photos():
    found = {}
    for person in ("adam", "maul", "ulin", "alya"):
        for path in pathlib.Path(args.photos).glob(f"{person}-foto.*") if args.photos else []:
            ffmpeg("-i", str(path), "-vf", "crop='min(iw,ih)':'min(iw,ih)',scale=320:320", "-frames:v", "1", str(SHOTS / f"photo-{person}.png"))
            found[person] = f"shots/photo-{person}.png"
    return found


# ---------------------------------------------------------------- footage from the local app
def capture():
    accounts = re.findall(r"^(\S+@example\.com) \| (\S+)", pathlib.Path("docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        context = browser.new_context(viewport={"width": 1120, "height": 700}, device_scale_factor=12 / 7)
        context.add_init_script("localStorage.setItem('deep-notes:bubi3d', 'on')")
        page = context.new_page()
        page.set_default_timeout(150_000)

        def api(method, route, body=None, ctx=context):
            res = ctx.request.fetch(f"{APP}/api/v1{route}", method=method, data=json.dumps(body) if body is not None else None,
                                    headers={"content-type": "application/json"}, timeout=150_000)
            assert res.ok, f"{method} {route} {res.status} {res.text()[:200]}"
            return res.json()["data"]

        api("POST", "/auth/login", {"email": accounts[0][0], "password": accounts[0][1]})
        title = "Computer Networks - study group"
        found = [n for n in api("GET", "/notebooks") if n["title"] == title]
        if found:
            notebook = found[0]["id"]
        else:
            notebook = api("POST", "/notebooks", {"title": title, "course": "Computer Networks"})["id"]
            text = re.sub(r"=== Halaman \d+ ===", "", pathlib.Path("backend/eval/demo-material.md").read_text(encoding="utf-8")).strip()
            api("POST", f"/notebooks/{notebook}/sources/text", {"title": "Catatan Jaringan Komputer (sintetis)", "text": text})
            token = api("POST", f"/notebooks/{notebook}/invites", {})["token"]
            for email, password in accounts[1:4]:
                other = browser.new_context()
                api("POST", "/auth/login", {"email": email, "password": password}, other)
                api("POST", f"/invites/{token}/accept", None, other)
                other.close()
        sources = api("GET", f"/notebooks/{notebook}/sources")
        source = next((s["id"] for s in sources if s["title"].startswith("Catatan Jaringan")), sources[0]["id"])
        base = f"{APP}/workspaces/{notebook}"
        clips = {}

        def snap(name, seconds):
            frames = clips.setdefault(name, [])
            path = SHOTS / f"{name}-{len(frames):03}.png"
            page.screenshot(path=str(path))
            frames.append((path.name, seconds))

        def live(name, seconds, step=0.12):
            # one screenshot per step keeps Bubi's gestures visible
            for _ in range(max(1, round(seconds / step))):
                snap(name, step)
                page.wait_for_timeout(int(step * 1000))

        def show(url, text):
            page.goto(url)
            page.wait_for_load_state("networkidle")
            page.get_by_text(text).first.wait_for()
            page.wait_for_timeout(1500)

        def scroll_to(locator, offset=90):
            locator.evaluate("(e, o) => window.scrollBy(0, e.getBoundingClientRect().top - o)", offset)
            page.wait_for_timeout(500)

        show(base, "Belajar bersama Bubi")
        live("home", DUR["home"])

        scroll_to(page.get_by_text("Belajar bersama Bubi").first, 110)
        box = page.get_by_label("Tanyakan sesuatu")
        question = "Apa fungsi switch pada topologi bintang?"
        snap("ask", 0.8)
        for end in range(3, len(question) + 3, 3):
            box.fill(question[:end])
            snap("ask", 0.13)
        snap("ask", 0.6)
        page.get_by_role("button", name="Tanyakan", exact=True).click()
        page.wait_for_timeout(250)
        snap("ask", 1.2)
        answer = page.get_by_text("Bubi menemukan jawabannya")
        answer.wait_for()
        page.wait_for_timeout(1200)
        scroll_to(answer, 200)
        snap("ask", 8)

        show(f"{base}/sources/{source}/map", "Daftar topik")
        # fit the whole tree into the card instead of scrolling it sideways
        page.get_by_role("img", name=re.compile("Peta konsep")).evaluate("e => { e.setAttribute('width', '100%'); e.removeAttribute('height'); }")
        page.wait_for_timeout(400)
        scroll_to(page.get_by_role("img", name=re.compile("Peta konsep")), 20)
        for _ in range(24):
            snap("map", DUR["map"] / 24)
            page.mouse.wheel(0, 1)
            page.wait_for_timeout(60)

        show(f"{base}/world", "Ruang 3D")
        page.locator("canvas").first.wait_for()
        scroll_to(page.locator("canvas").first, 40)
        page.wait_for_timeout(2500)

        def walk(station, frames):
            page.get_by_role("button", name=station, exact=True).click()
            scroll_to(page.locator("canvas").first, 40)
            for _ in range(frames):
                snap("class", DUR["class"] / 36)
                page.wait_for_timeout(90)

        walk("Rak materi", 12)
        walk("Arena game", 18)
        page.get_by_role("region", name="Ruang game").wait_for()
        page.wait_for_timeout(2500)
        scroll_to(page.get_by_role("region", name="Ruang game"), 150)
        for _ in range(10):
            snap("class", DUR["class"] / 36)
            page.wait_for_timeout(90)

        # A real duel with two demo accounts: the second player answers first, which reveals the answer key,
        # so the recorded player can show a correct round.
        game = api("POST", f"/notebooks/{notebook}/sessions", {"mode": "duel", "rounds": 3, "gameTypes": ["mcq"], "sourceIds": [source]})
        other = browser.new_context()
        api("POST", "/auth/login", {"email": accounts[1][0], "password": accounts[1][1]}, other)
        sid = game["id"]
        api("POST", f"/notebooks/{notebook}/sessions/{sid}/join", None, other)
        started = api("POST", f"/notebooks/{notebook}/sessions/{sid}/start")
        count = len(started["rounds"][0]["items"])
        key = api("POST", f"/notebooks/{notebook}/sessions/{sid}/rounds/0/answer", {"answers": [0] * count}, other)
        other.close()
        correct = [r["correctAnswer"] for r in sorted(key["results"], key=lambda r: r["index"])]
        print("answer key", correct)
        page.goto(f"{base}/sessions/{sid}")
        page.locator("input[type=radio]").first.wait_for()
        page.wait_for_timeout(1500)
        snap("game", 1.4)
        for index in range(count):
            option = page.locator("fieldset label").nth(int(correct[index]))
            scroll_to(page.locator("article").first, 110)
            snap("game", 0.5)
            option.click()
            page.wait_for_timeout(300)
            snap("game", 0.6)
            if index < count - 1:
                page.get_by_role("button", name="Soal berikutnya").click()
                page.wait_for_timeout(450)
        page.get_by_role("button", name=re.compile("Kirim jawaban")).click()
        page.get_by_text(re.compile("benar", re.I)).first.wait_for()
        page.wait_for_timeout(3000)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(600)
        live("game", 5)

        show(f"{base}/team", "Kontribusi")
        live("team", DUR["team"])

        if not api("GET", f"/notebooks/{notebook}/notes"):
            api("POST", f"/notebooks/{notebook}/notes", {"title": "Ringkasan topologi bintang", "body": "Semua perangkat terhubung ke switch pusat. Jika satu kabel putus, hanya satu perangkat yang terdampak.", "sourceId": source, "page": None})
            api("POST", f"/notebooks/{notebook}/discussion", {"body": "Besok kita bahas perbedaan TCP dan UDP, ya?", "sourceId": source})
            friend = browser.new_context()
            api("POST", "/auth/login", {"email": accounts[1][0], "password": accounts[1][1]}, friend)
            api("POST", f"/notebooks/{notebook}/discussion", {"body": "Siap. Saya siapkan contoh kapan UDP lebih cocok.", "sourceId": None}, friend)
            friend.close()
        show(f"{base}/discussion", "Diskusi workspace")
        page.get_by_text("Siap. Saya siapkan").first.wait_for()
        scroll_to(page.get_by_text("Besok kita bahas").first, 200)
        snap("discuss", 5)
        show(f"{base}/notes", "Catatan workspace")
        page.get_by_text("Ringkasan topologi bintang").first.wait_for()
        page.get_by_text("Ringkasan topologi bintang").first.click()
        page.wait_for_timeout(700)
        snap("discuss", 4)

        # the mascot, with a transparent background, for the title and end cards
        art = browser.new_page(viewport={"width": 700, "height": 700})
        art.set_content(f'<body style="margin:0;background:transparent"><img id="m" src="{APP}/assets/bubi-semangat.svg" style="height:640px"></body>')
        art.wait_for_function("document.getElementById('m').complete")
        art.screenshot(path=str(SHOTS / "bubi.png"), omit_background=True, clip=art.locator("#m").evaluate("e => { const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; }"), timeout=150_000)
        art.set_content(f'<body style="margin:0;background:transparent"><img id="m" src="{APP}/assets/bubi-sedih.svg" style="height:640px"></body>')
        art.wait_for_function("document.getElementById('m').complete")
        art.screenshot(path=str(SHOTS / "bubi-sad.png"), omit_background=True, clip=art.locator("#m").evaluate("e => { const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; }"), timeout=150_000)
        browser.close()
    (SHOTS / "clips.json").write_text(json.dumps(clips), encoding="utf-8")


def build_clips():
    clips = json.loads((SHOTS / "clips.json").read_text(encoding="utf-8"))
    for name, frames in clips.items():
        # stretch or squeeze the captured steps so each one stays visible within the narrated scene
        factor = DUR[name] / sum(d for _, d in frames)
        frames = [(f, d * factor) for f, d in frames]
        listing = "".join(f"file '{(SHOTS / f).as_posix()}'\nduration {d:.3f}\n" for f, d in frames)
        listing += f"file '{(SHOTS / frames[-1][0]).as_posix()}'\n"
        (SHOTS / f"{name}.txt").write_text(listing, encoding="utf-8")
        ffmpeg("-f", "concat", "-safe", "0", "-i", str(SHOTS / f"{name}.txt"), "-vf", f"crop=iw-206:ih:206:0,fps=30,tpad=stop_mode=clone:stop_duration={DUR[name]},format=yuv420p",
               "-t", str(DUR[name]), "-c:v", "libx264", "-crf", "14", str(WORK / f"{name}.mp4"))


# ---------------------------------------------------------------- music bed and sound effects (generated, no samples)
SR = 44100


def soundtrack(path):
    total = sum(DUR.values())
    buf = np.zeros(int(total * SR) + SR)
    rng = np.random.default_rng(7)

    def put(x, t, vol):
        i = int(t * SR)
        x = x[: len(buf) - i]
        buf[i:i + len(x)] += x * vol

    def tone(freq, dur, attack, release, harmonics=(1.0,)):
        t = np.arange(int(dur * SR)) / SR
        s = sum(a * np.sin(2 * np.pi * freq * (k + 1) * t) for k, a in enumerate(harmonics))
        e = np.minimum(t / attack, 1) * np.minimum((dur - t) / release, 1).clip(0)
        return s * e

    note = lambda m: 440 * 2 ** ((m - 69) / 12)
    chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]]  # Cmaj7 Am7 Fmaj7 G7
    beat = 60 / 96
    bar = 4 * beat
    kick_t = np.arange(int(0.3 * SR)) / SR
    kick = np.sin(2 * np.pi * np.cumsum(48 + 70 * np.exp(-kick_t * 28)) / SR) * np.exp(-kick_t / 0.1)
    for n in range(math.ceil(total / bar)):
        t0 = n * bar
        chord = chords[n % 4]
        for m in chord:
            put(tone(note(m), bar + 0.5, 0.5, 0.7, (1, 0.18)), t0, 0.035)
        for b in range(4):
            put(tone(note(chord[0] - 24), beat * 0.9, 0.02, 0.25, (1, 0.2)), t0 + b * beat, 0.13 if b in (0, 2) else 0.05)
        if DUR["hook"] <= t0 < total - 8:
            for e in range(8):
                m = chord[[0, 2, 1, 3, 2, 1, 3, 2][e]] + 12
                pl = tone(note(m), 0.45, 0.004, 0.4, (1, 0.35, 0.1)) * np.exp(-np.arange(int(0.45 * SR)) / SR / 0.14)
                put(pl, t0 + e * beat / 2, 0.075)
            for b in range(4):
                if b in (0, 2):
                    put(kick, t0 + b * beat, 0.22)
                hat = np.diff(rng.standard_normal(int(0.05 * SR)), prepend=0) * np.exp(-np.arange(int(0.05 * SR)) / SR / 0.012)
                put(hat, t0 + b * beat + beat / 2, 0.025)
    start = 0
    for s in SCENES:
        if start:
            d = int(0.7 * SR)
            noise = np.convolve(rng.standard_normal(d), np.ones(14) / 14, mode="same")
            put(noise * np.sin(np.linspace(0, math.pi, d)) ** 3, start - 0.35, 0.28)
            put(tone(note(88), 0.5, 0.003, 0.45), start + 0.12, 0.05)
        start += s["dur"]
    buf = buf[: int(total * SR)]
    fade = int(1.5 * SR)
    buf[-fade:] *= np.linspace(1, 0, fade)
    # narration on top; the music drops while someone speaks
    voice = np.zeros_like(buf)
    gain = np.ones_like(buf)
    at = 0
    for s in SCENES:
        with wave.open(str(WORK / f"voice-{args.voice}" / f"{s['id']}.wav")) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
        i = int((at + s["voice_at"]) * SR)
        x = x[: len(buf) - i]
        voice[i:i + len(x)] += x
        gain[max(i - int(0.2 * SR), 0):i + len(x) + int(0.2 * SR)] = 0.16
        at += s["dur"]
    width = int(0.25 * SR)
    summed = np.cumsum(np.concatenate([np.full(width // 2, gain[0]), gain, np.full(width - width // 2, gain[-1])]))
    gain = (summed[width:] - summed[:-width]) / width
    buf = buf * (0.5 / np.abs(buf).max()) * gain + voice
    buf *= 0.9 / np.abs(buf).max()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((buf * 32767).astype("<i2").tobytes())


# ---------------------------------------------------------------- composition (After Effects style script)
JSX = r"""
var INK=[0.078,0.224,0.294], CREAM=[1,0.976,0.965], NAVY=[0.075,0.21,0.265], DEEP=[0.04,0.13,0.17], MINT=[0.74,0.92,0.86], TEAL=[0.07,0.60,0.55], PAPER=[0.95,0.98,0.97], WHITE=[1,1,1], MUTED=[0.33,0.46,0.50], AMBER=[1,0.80,0.40];
var total=0; for (var i=0;i<SCENES.length;i++) total+=SCENES[i].dur;
var film=app.project.items.addComp("Deep Notes semifinal",1920,1080,1,total,30);
function item(name){ return app.project.importFile(new ImportOptions(new File(ROOT+"/"+name))); }
var bubi=item("shots/bubi.png"); var sad=item("shots/bubi-sad.png");
function ease(p){ try { var e=new KeyframeEase(0,75); for (var k=1;k<=p.numKeys;k++){ var n=(p.value instanceof Array && !p.isSpatial)?p.value.length:1; var a=[]; for (var j=0;j<n;j++) a.push(e); p.setTemporalEaseAtKey(k,a,a);} } catch (x) {} }
function anim(p,keys){ for (var i=0;i<keys.length;i++) p.setValueAtTime(keys[i][0],keys[i][1]); ease(p); }
function solid(c,color,name){ return c.layers.addSolid(color,name,c.width,c.height,1,c.duration); }
function text(c,str,size,color,x,y,o){
  o=o||{}; var l=c.layers.addText(str); var p=l.property("Source Text"); var d=p.value;
  d.fontSize=size; d.font=o.bold===false?"SegoeUI":"SegoeUI-Bold"; d.fillColor=color; d.applyFill=true;
  d.justification=o.center?ParagraphJustification.CENTER_JUSTIFY:ParagraphJustification.LEFT_JUSTIFY;
  if (o.leading) d.leading=o.leading; if (o.tracking) d.tracking=o.tracking; p.setValue(d);
  var at=o.at||0; var pos=l.property("Position");
  anim(pos,[[at,[x,y+46]],[at+0.65,[x,y]]]); anim(l.property("Opacity"),[[0,0],[at,0],[at+0.5,100],[c.duration-0.35,100],[c.duration-0.02,0]]);
  return l;
}
function dot(c,color,size,x,y,x2,y2,op){
  var l=c.layers.addShape(); var g=l.property("ADBE Root Vectors Group");
  var el=g.addProperty("ADBE Vector Shape - Ellipse"); el.property("ADBE Vector Ellipse Size").setValue([size,size]);
  var f=g.addProperty("ADBE Vector Graphic - Fill"); f.property("ADBE Vector Fill Color").setValue(color);
  l.property("Opacity").setValue(op); anim(l.property("Position"),[[0,[x,y]],[c.duration,[x2,y2]]]); return l;
}
function rounded(l,w,h,r){
  var k=r*0.5523; var s=new Shape();
  s.vertices=[[r,0],[w-r,0],[w,r],[w,h-r],[w-r,h],[r,h],[0,h-r],[0,r]];
  s.inTangents=[[-k,0],[0,0],[0,-k],[0,0],[k,0],[0,0],[0,k],[0,0]];
  s.outTangents=[[0,0],[k,0],[0,0],[0,k],[0,0],[-k,0],[0,0],[0,-k]]; s.closed=true;
  l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom").property("ADBE Mask Shape").setValue(s);
}
function mascot(c,x,y,scale,at,art){
  var l=c.layers.add(art||bubi);
  anim(l.property("Scale"),[[at,[0,0]],[at+0.45,[scale*1.1,scale*1.1]],[at+0.7,[scale,scale]]]);
  var keys=[]; for (var t=0;t<=c.duration;t+=0.8) keys.push([t,[x,y+((Math.round(t/0.8)%2)?-22:0)]]);
  anim(l.property("Position"),keys); anim(l.property("Opacity"),[[0,0],[at,0],[at+0.2,100],[c.duration-0.35,100],[c.duration-0.02,0]]); return l;
}
function fadeIn(l,c,at){ anim(l.property("Opacity"),[[0,0],[at,0],[at+0.35,100],[c.duration-0.35,100],[c.duration-0.02,0]]); }
function panel(c,color,w,h,x,y,r,at){
  var l=c.layers.addSolid(color,"panel",w,h,1,c.duration); rounded(l,w,h,r);
  anim(l.property("Position"),[[at,[x,y+40]],[at+0.5,[x,y]]]); fadeIn(l,c,at); return l;
}
function logo(c,name,scale,y){
  var l=c.layers.add(item(name)); l.property("Position").setValue([960,y]); l.property("Scale").setValue([scale,scale]);
  anim(l.property("Opacity"),[[0,100],[c.duration-0.35,100],[c.duration-0.02,0]]); return l;
}
function subtitles(c,cues){
  for (var q=0;q<cues.length;q++){
    var t0=Math.max(cues[q][0],0.06), t1=cues[q][1], w=Math.round(cues[q][2].length*18.5)+80;
    var bg=c.layers.addSolid(DEEP,"caption bg",w,62,1,c.duration); rounded(bg,w,62,20); bg.property("Position").setValue([960,1030]);
    var l=c.layers.addText(cues[q][2]); var p=l.property("Source Text"); var d=p.value;
    d.fontSize=34; d.font="SegoeUI-Bold"; d.fillColor=WHITE; d.applyFill=true; d.justification=ParagraphJustification.CENTER_JUSTIFY; p.setValue(d);
    l.property("Position").setValue([960,1042]);
    var layers=[[bg,92],[l,100]];
    for (var m=0;m<2;m++){ var o=layers[m][0].property("Opacity"); o.setValueAtTime(0,0); o.setValueAtTime(t0-0.04,0); o.setValueAtTime(t0,layers[m][1]); o.setValueAtTime(t1-0.05,layers[m][1]); o.setValueAtTime(t1-0.01,0); }
  }
}
var start=0;
for (var i=0;i<SCENES.length;i++){
  var s=SCENES[i]; var c=app.project.items.addComp(s.id,1920,1080,1,s.dur,30);
  var isApp=false; for (var a=0;a<APPS.length;a++) if (APPS[a]===s.id) isApp=true;
  if (s.id==="hook"){
    solid(c,PAPER,"bg"); dot(c,MINT,900,1650,120,1560,200,60);
    text(c,"Exam next week.",104,NAVY,130,330,{at:0.15});
    text(c,"Which answer can you trust?",52,TEAL,134,430,{at:s.dur*0.55});
    var chat=[["Who has the slides from week 3?",230,0.5],["Which file is the latest one?",370,1.5],["Check the pinned message",510,2.4],["The AI says UDP is reliable. Really?",650,s.dur*0.55]];
    for (var n=0;n<chat.length;n++){ var m=chat[n], x=1040+(n%2)*110; panel(c,n===3?AMBER:WHITE,700,100,x+350,m[1],30,m[2]); text(c,m[0],34,NAVY,x+40,m[1]+12,{at:m[2]+0.05,bold:n===3}); }
    mascot(c,460,700,36,1.2,sad);
    text(c,"Illustration",22,MUTED,134,940,{at:0.5,bold:false});
  } else if (s.id==="crew"){
    solid(c,DEEP,"bg"); dot(c,TEAL,820,1760,120,1660,200,20);
    text(c,"MEET THE TEAM",32,MINT,960,150,{at:0.15,center:true,tracking:120});
    text(c,"Aku Nak Menang Hackathon",76,WHITE,960,260,{at:0.35,center:true});
    var crew=[["adam","Sulthan Adam\nRahmadi","Leader \u00b7 PM \u00b7 Backend"],["maul","Maulvi Ilmullah\nFaturrahman Al Afghani","Frontend and testing"],["ulin","Ulinnuha\nMahbubi","Frontend and testing"],["alya","Alya\nNugrahanti","Design and animation"]];
    for (var n=0;n<4;n++){
      var x=300+n*440, at=0.8+n*(s.dur-3.5)/4, who=crew[n];
      panel(c,PAPER,400,540,x,630,36,at);
      if (PHOTOS[who[0]]){ var ph=c.layers.add(item(PHOTOS[who[0]])); rounded(ph,320,320,160); anim(ph.property("Position"),[[at,[x,570]],[at+0.5,[x,530]]]); fadeIn(ph,c,at); }
      else { panel(c,MINT,260,260,x,530,130,at); text(c,who[0].charAt(0).toUpperCase(),130,NAVY,x,575,{at:at+0.05,center:true}); }
      text(c,who[1],30,NAVY,x,750,{at:at+0.1,center:true,leading:40});
      text(c,who[2],27,TEAL,x,855,{at:at+0.2,center:true});
    }
  } else if (s.id==="title"){
    solid(c,INK,"bg"); logo(c,"logo-title.mp4",76,460);
    text(c,"STACK 2026  \u00b7  CASE 1: SMARTER CAMPUS AND LEARNING",30,MINT,960,150,{at:0.2,tracking:60,center:true});
    text(c,"Shared, source-grounded AI notebooks for student study groups",46,WHITE,960,780,{at:1.9,bold:false,center:true});
    text(c,"Team Aku Nak Menang Hackathon",36,AMBER,960,880,{at:2.3,center:true});
  } else if (s.id==="problem"){
    solid(c,PAPER,"bg"); dot(c,MINT,760,1760,980,1660,900,55);
    text(c,s.eyebrow,32,TEAL,140,180,{at:0.15,tracking:120});
    text(c,s.head,86,NAVY,136,290,{at:0.35,leading:102});
    for (var n=0;n<s.lines.length;n++){
      var y=540+n*90, at=0.8+n*(s.dur-3)/4;
      var b=dot(c,n===3?AMBER:TEAL,26,158,y-13,158,y-13,100); anim(b.property("Opacity"),[[0,0],[at,0],[at+0.3,100],[c.duration-0.35,100],[c.duration-0.02,0]]);
      text(c,s.lines[n],42,NAVY,205,y,{at:at,bold:n===3});
    }
    text(c,s.foot,26,MUTED,140,930,{at:s.dur*0.6,bold:false});
    mascot(c,1620,330,46,1.0,sad);
  } else if (isApp){
    var light=!(i%2); solid(c,light?PAPER:NAVY,"bg"); dot(c,light?MINT:TEAL,1000,1500,1100,1420,960,light?60:28); dot(c,light?TEAL:MINT,300,60,60,150,130,10);
    var f=item(s.id+".mp4"); var v=c.layers.add(f); rounded(v,f.width,f.height,30);
    var d=v.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow"); d.property(2).setValue(35); d.property(4).setValue(34); d.property(5).setValue(90);
    v.threeDLayer=true; var K=1130/f.width*100;
    anim(v.property("Position"),[[0,[2200,505,0]],[0.7,[1320,495,0]],[s.dur-0.45,[1305,495,0]],[s.dur-0.02,[1190,495,0]]]);
    anim(v.property("Y Rotation"),[[0,-30],[0.7,-7],[s.dur*0.55,-3],[s.dur,-1]]);
    anim(v.property("Scale"),[[0,[K*0.9,K*0.9,100]],[0.7,[K*0.98,K*0.98,100]],[s.dur,[K*1.02,K*1.02,100]]]);
    anim(v.property("Opacity"),[[0,0],[0.35,100],[s.dur-0.3,100],[s.dur-0.02,0]]);
    text(c,s.eyebrow,28,light?TEAL:MINT,90,330,{at:0.25,tracking:120});
    text(c,s.head,62,light?NAVY:WHITE,87,420,{at:0.45,leading:76});
    text(c,s.sub,31,light?MUTED:MINT,90,625,{at:0.95,bold:false,leading:46});
    text(c,"Local build \u00b7 sample material: team notes, Wikipedia (CC BY-SA), PLOS (CC BY) \u00b7 interface in Indonesian",22,light?MUTED:MINT,90,60,{at:0.6,bold:false});
  } else if (s.id==="status"){
    solid(c,DEEP,"bg"); dot(c,TEAL,820,1820,80,1720,170,20);
    text(c,"WHERE WE ARE",32,MINT,140,150,{at:0.15,tracking:120});
    text(c,"What works, and what does not yet.",70,WHITE,136,250,{at:0.35});
    var cols=[["WORKING",TEAL,140,"Shared notebooks and invites\nCited answers from sources\nConcept map and 3D study room\nQuizzes, games, group board\nShared notes and discussion\nFeed, friends, publishing",1.4],
              ["STILL BEING TESTED",AMBER,760,"Live games with several players\nClassroom presence for a group\nAccepting friend requests\nAudio transcription",4.2],
              ["NOT READY",[1,0.56,0.52],1340,"Password reset e-mail\nVoice input",6.6]];
    for (var q=0;q<cols.length;q++){ var k=cols[q]; var at=[0.8,s.dur*0.42,s.dur*0.7][q]; text(c,k[0],34,k[1],k[2],400,{at:at,tracking:80}); text(c,k[3],36,WHITE,k[2],480,{at:at+0.3,bold:false,leading:62}); }
    text(c,"Next: a trial with students, fixes from their feedback, more survey answers.",34,MINT,140,920,{at:s.dur*0.78,bold:false});
  } else {
    solid(c,CREAM,"bg"); logo(c,"logo-end.mp4",76,430);
    text(c,"Learn together. Check every answer at its source.",44,TEAL,960,780,{at:2.0,center:true});
    text(c,"deepnotes-app.vercel.app",36,NAVY,960,880,{at:2.4,center:true});
    text(c,"Aku Nak Menang Hackathon  \u00b7  STACK 2026  \u00b7  AI narration",28,MUTED,960,945,{at:2.7,center:true,bold:false});
  }
  subtitles(c,s.captions);
  var layer=film.layers.add(c); layer.startTime=start; start+=s.dur;
}
var music=film.layers.add(item("music.wav"));
writeLn("duration "+total);
"""

if not args.reuse_footage:
    capture()
narrate()
build_clips()
for source, target, scene in (("logo-animation-dark.mp4", "logo-title.mp4", "title"), ("logo-animation.mp4", "logo-end.mp4", "end")):
    # hold the last frame of the logo animation until the scene is over
    ffmpeg("-i", str(pathlib.Path(args.logo) / source), "-vf", f"tpad=stop_mode=clone:stop_duration={DUR[scene]}", "-t", str(DUR[scene]),
           "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p", str(WORK / target))
soundtrack(WORK / "music.wav")
script = WORK / "film.jsx"
script.write_text(f'var ROOT={json.dumps(WORK.as_posix())};\nvar SCENES={json.dumps(SCENES)};\nvar APPS={json.dumps(APP_SCENES)};\nvar PHOTOS={json.dumps(photos())};\n{JSX}', encoding="utf-8")
project = WORK / "film.ecproj"
subprocess.run([EC, "script", str(script), "--empty", "--save-as", str(project)], check=True, cwd=WORK)
film = "Deep Notes semifinal"
if args.preview:
    at = 0
    for n, s in enumerate(SCENES):
        subprocess.run([EC, "render-frame", "--project", str(project), "--comp", film, "--time", str(at + s["dur"] * 0.8), "--gpu", "--max-side", "960", "--out", str(WORK / f"preview-{n:02}.png")], check=True)
        at += s["dur"]
    ffmpeg("-framerate", "1", "-i", str(WORK / "preview-%02d.png"), "-vf", "scale=640:360,tile=3x5:padding=8", "-frames:v", "1", str(WORK / "sheet.png"))
    print("preview:", WORK / "sheet.png")
else:
    raw = WORK / "film-raw.mp4"
    subprocess.run([EC, "render", "--project", str(project), "--comp", film, "--out", str(raw), "--format", "h264", "--gpu", "--audio", "on", "--bitrate", "12000"], check=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg("-i", str(raw), "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(OUT))
    print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=width,height,codec_name", "-of", "compact", str(OUT)], capture_output=True, text=True).stdout)
