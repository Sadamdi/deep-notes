"""Multiplayer check through the UI on the LOCAL app, with the four local test accounts in four browsers:
a group game with four players, a duel that turns a third player away, a weekly quiz taken by several members,
classroom presence, live avatars in the 3D room. Screenshots go to agents/work/2026-12-01-multiplayer/shots.
Needs the local stack (frontend :5173, backend :4000) and docs/local/TESTING_ACCOUNTS.local.md.
Usage: python multiplayer_ui.py [n=2|3|4] [stage ...]   stages: group duel weekly exam class world access (default: all)
With n=2 only two accounts play: group of two, and a duel without the third player."""
import json
import pathlib
import re
import sys
import time

from playwright.sync_api import sync_playwright

APP = "http://localhost:5173"
HERE = pathlib.Path(__file__).parent
SHOTS = HERE / "shots"
SHOTS.mkdir(exist_ok=True)
ACCOUNTS = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)
count = next((int(a[2:]) for a in sys.argv[1:] if a.startswith("n=")), 4)
stages = {a for a in sys.argv[1:] if not a.startswith("n=")} or {"group", "duel", "weekly", "exam", "class", "world", "access"}
report: list[str] = []


def say(line: str):
    print(line, flush=True)
    report.append(line)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"])
    players = []
    for email, password in ACCOUNTS[:count]:
        context = browser.new_context(viewport={"width": 1280, "height": 800})
        context.add_init_script("localStorage.setItem('deep-notes:world-tour-done', '1'); localStorage.setItem('deep-notes:bubi3d', 'on')")
        context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": email, "password": password}), headers={"content-type": "application/json"})
        me = context.request.get(f"{APP}/api/v1/auth/me").json()["data"]
        page = context.new_page()
        page.set_default_timeout(120_000)
        players.append({"ctx": context, "page": page, "name": me["name"]})
    host = players[0]
    notebook = next(n["id"] for n in host["ctx"].request.get(f"{APP}/api/v1/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
    say(f"players: {[p['name'] for p in players]}")

    def shot(player, name):
        player["page"].screenshot(path=str(SHOTS / f"{name}.png"))

    def create_session(player, mode_label):
        page = player["page"]
        page.goto(f"{APP}/game/{notebook}")
        page.locator("#game-mode").select_option(label=mode_label)
        page.get_by_role("checkbox", name="Pilihan ganda").check()
        page.get_by_role("button", name="Mulai sesi").first.click()
        page.wait_for_url(re.compile(r"/sessions/"), timeout=150_000)
        page.get_by_role("heading", name="Menunggu pemain").wait_for()
        return page.url.rsplit("/", 1)[-1]

    def join(player, sid):
        page = player["page"]
        page.goto(f"{APP}/game/{notebook}/sessions/{sid}")
        page.get_by_role("heading", name="Menunggu pemain").wait_for()
        button = page.get_by_role("button", name=re.compile("Gabung"))
        if button.count() and button.first.is_enabled():
            button.first.click()
            page.wait_for_timeout(1500)
        alerts = [a.inner_text() for a in page.get_by_role("alert").all()]
        return page.locator("main").inner_text(), alerts

    def play_round(player):
        page = player["page"]
        page.get_by_role("radio").first.wait_for()
        for _ in range(12):
            radios = [r for r in page.locator("main").get_by_role("radio").all() if r.is_visible()]
            if radios:
                radios[0].click(force=True)
            next_button = page.get_by_role("button", name="Soal berikutnya")
            if next_button.count() and next_button.is_visible() and next_button.is_enabled():
                next_button.click()
                page.wait_for_timeout(250)
            else:
                break
        page.get_by_role("button", name=re.compile("Kirim jawaban")).click()
        page.get_by_text("RONDE SELESAI", exact=False).first.wait_for(timeout=60_000)

    if "group" in stages:
        say(f"== group session, {len(players)} players")
        sid = create_session(host, "Kelompok, maksimal 12 pemain")
        shot(host, "g1-host-waiting")
        for player in players[1:]:
            text, alerts = join(player, sid)
            say(f"{player['name']} joined: alerts={alerts}")
        host["page"].wait_for_timeout(5000)
        host["page"].get_by_text(re.compile(rf"Pemain \({len(players)}/12\)")).wait_for(timeout=30_000)
        say(f"host sees: Pemain ({len(players)}/12)")
        shot(host, f"g2-host-{len(players)}-players")
        shot(players[1], "g2b-guest-waiting")
        host["page"].get_by_role("button", name="Mulai sesi").click()
        for player in players:
            player["page"].get_by_role("radio").first.wait_for(timeout=60_000)
        say(f"all {len(players)} see round 1")
        shot(players[-1], f"g3-guest-round1-n{len(players)}")
        for player in players:
            play_round(player)
        time.sleep(6)
        for player in players:
            board = player["page"].get_by_label("Papan skor langsung")
            say(f"{player['name']} board: " + (board.inner_text().replace(chr(10), ' | ')[:220] if board.count() else "no live board"))
        shot(host, "g4-host-after-round1")
        shot(players[-1], f"g4b-guest-after-round1-n{len(players)}")

    if "duel" in stages:
        say("== duel: two players, a third is turned away")
        sid = create_session(host, "Duel bersama teman")
        text, alerts = join(players[1], sid)
        say(f"{players[1]['name']} joined duel: alerts={alerts}")
        if len(players) >= 3: text, alerts = join(players[2], sid)
        if len(players) >= 3: full = re.search(r"Pemain \(\d+/\d+\)", players[2]["page"].locator("body").inner_text())
        if len(players) >= 3: say(f"{players[2]['name']} on a full duel: {full.group(0) if full else '?'} alerts={alerts} button={[b.inner_text() for b in players[2]['page'].locator('main').get_by_role('button').all()][-2:]}")
        if len(players) >= 3: shot(players[2], "d1-third-player-full-duel")
        host["page"].wait_for_timeout(4000)
        host["page"].get_by_role("button", name="Mulai sesi").click()
        players[1]["page"].get_by_role("radio").first.wait_for(timeout=60_000)
        play_round(players[1])
        shot(players[1], "d2-duel-after-round")
        if len(players) >= 3: players[2]["page"].reload()
        if len(players) >= 3: players[2]["page"].wait_for_timeout(3000)
        if len(players) >= 3: say(f"{players[2]['name']} after start: " + players[2]["page"].locator("main").inner_text()[:160].replace(chr(10), " | "))
        if len(players) >= 3: shot(players[2], "d3-outsider-after-start")

    if "weekly" in stages:
        say("== weekly quiz taken by several members")
        page = host["page"]
        page.goto(f"{APP}/game/{notebook}")
        page.locator("#quiz-kind").select_option(label="Kuis mingguan")
        page.locator("#quiz-due").fill("2026-12-08T21:00")
        page.get_by_role("button", name="Mulai latihan").click()
        page.wait_for_url(re.compile(r"/quizzes/"), timeout=150_000)
        quiz_url = page.url
        for player in players:
            p = player["page"]
            if p.url != quiz_url:
                p.goto(quiz_url)
            p.get_by_role("radio").first.wait_for()
            for _ in range(12):
                radios = [r for r in p.locator("main").get_by_role("radio").all() if r.is_visible()]
                if radios:
                    radios[0].click(force=True)
                nxt = p.get_by_role("button", name="Selanjutnya")
                if nxt.count() and nxt.is_visible() and nxt.is_enabled():
                    nxt.click()
                    p.wait_for_timeout(200)
                else:
                    break
            p.get_by_role("button", name=re.compile("Kumpulkan")).click()
            dialog = p.get_by_role("dialog")
            if dialog.count():
                confirm = [b for b in dialog.get_by_role("button").all() if "Kumpulkan" in b.inner_text()]
                if confirm:
                    confirm[0].click()
            p.get_by_text("Sesi selesai", exact=False).first.wait_for(timeout=60_000)
        host["page"].get_by_role("button", name="Papan skor").first.click()
        host["page"].wait_for_timeout(2500)
        text = host["page"].locator("body").inner_text()
        start = text.find("Papan skor")
        say("weekly board: " + text[start:start + 300].replace(chr(10), " | "))
        shot(host, "w1-weekly-board")
        players[1]["page"].goto(quiz_url)
        players[1]["page"].wait_for_timeout(3000)
        say("second attempt: " + players[1]["page"].locator("main").inner_text()[:200].replace(chr(10), " | "))
        shot(players[1], "w2-weekly-second-attempt")

    if "exam" in stages:
        say("== timed exam taken by three members at the same time")
        page = host["page"]
        page.goto(f"{APP}/game/{notebook}")
        page.locator("#quiz-kind").select_option(label="Ujian bertimer")
        page.get_by_role("button", name="Mulai latihan").click()
        page.wait_for_url(re.compile(r"/quizzes/"), timeout=150_000)
        exam_url = page.url
        for player in players[1:3]:
            player["page"].goto(exam_url)
        for player in players[:3]:
            player["page"].get_by_role("radio").first.wait_for()
        say("timers: " + " / ".join(re.search(r"\d+:\d\d", p["page"].locator("main").inner_text()).group(0) if re.search(r"\d+:\d\d", p["page"].locator("main").inner_text()) else "?" for p in players[:3]))
        shot(players[1], "e1-exam-running")
        for player in players[:3]:
            p = player["page"]
            for _ in range(20):
                radios = [r for r in p.locator("main").get_by_role("radio").all() if r.is_visible()]
                if radios:
                    radios[0].click(force=True)
                nxt = p.get_by_role("button", name="Selanjutnya")
                if nxt.count() and nxt.is_visible() and nxt.is_enabled():
                    nxt.click()
                    p.wait_for_timeout(200)
                else:
                    break
            p.get_by_role("button", name=re.compile("Kumpulkan")).click()
            dialog = p.get_by_role("dialog")
            if dialog.count():
                confirm = [b for b in dialog.get_by_role("button").all() if "Kumpulkan" in b.inner_text()]
                if confirm:
                    confirm[0].click()
            try:
                p.get_by_text("Sesi selesai", exact=False).first.wait_for(timeout=60_000)
            except Exception:
                p.screenshot(path=str(SHOTS / f"e-fail-{player['name']}.png"), full_page=True)
                say(f"{player['name']} exam did not finish: " + p.locator('body').inner_text()[:400].replace(chr(10), ' | '))
                raise
        host["page"].get_by_role("button", name="Papan skor").first.click()
        board = host["page"].get_by_role("dialog")
        board.get_by_text(re.compile("Demo")).first.wait_for(timeout=20_000)
        say("exam board: " + board.inner_text()[:300].replace(chr(10), " | "))
        shot(host, "e2-exam-board")

    if "class" in stages:
        say("== classroom presence with four members")
        for player in players:
            p = player["page"]
            p.goto(f"{APP}/workspaces/{notebook}/class")
            p.get_by_role("button", name="Hadir di kelas").click()
            p.wait_for_timeout(800)
        time.sleep(16)
        players[0]["page"].reload()
        players[0]["page"].wait_for_timeout(4000)
        text = players[0]["page"].locator("main").inner_text()
        i = text.find("Sedang hadir")
        say("presence: " + text[i:i + 120].replace(chr(10), " | "))
        shot(players[0], "c1-class-presence")

    if "world" in stages:
        say("== 3D room with live avatars")
        for player in players:
            p = player["page"]
            p.goto(f"{APP}/workspaces/{notebook}/world")
            p.locator("canvas").first.wait_for()
            p.get_by_role("button", name="Layar penuh").click()
        time.sleep(6)
        moves = ["d", "a", "s", "w"]
        for player, key in zip(players, moves):
            player["page"].keyboard.down(key)
        time.sleep(1.2)
        for player, key in zip(players, moves):
            player["page"].keyboard.up(key)
        time.sleep(6)
        for player in players:
            tags = player["page"].locator(".world-tag--friend").all_inner_texts()
            say(f"{player['name']} sees avatars: {tags}")
        shot(players[0], "r1-world-host")
        shot(players[2], "r2-world-guest")
        players[3]["page"].close()
        time.sleep(12)
        say(f"12 s after one closes the tab, {players[0]['name']} sees: {players[0]['page'].locator('.world-tag--friend').all_inner_texts()}")
        time.sleep(6)
        say(f"18 s after (presence lease is 15 s), {players[0]['name']} sees: {players[0]['page'].locator('.world-tag--friend').all_inner_texts()}")
        shot(players[0], "r3-world-after-leave")
    if "access" in stages:
        say("== public workspace: a non-member reads, asks for edit access, the owner approves")
        owner, outsider = players[0], players[1]
        page = owner["page"]
        page.goto(f"{APP}/workspaces/new")
        page.locator("#workspace-title").fill(f"Publik baca {int(time.time()) % 10000}")
        page.locator("#workspace-course").fill("Jaringan Komputer")
        page.get_by_text("Publik · Viewer only").first.click()
        page.get_by_role("button", name="Buat workspace").click()
        page.wait_for_url(re.compile(r"/workspaces/[0-9a-f-]{36}$"))
        public_id = page.url.rsplit("/", 1)[-1]
        page.get_by_role("button", name="Tulis catatan").click()
        page.locator("#source-title").fill("Catatan publik")
        page.locator("#source-text").fill("Topologi bintang memakai switch pusat sebagai titik koneksi semua perangkat.")
        page.get_by_role("dialog").get_by_role("button", name="Simpan sebagai sumber").click()
        page.wait_for_timeout(4000)
        o = outsider["page"]
        o.goto(f"{APP}/discover")
        o.wait_for_timeout(4000)
        say("outsider sees it in Jelajah: " + str("Publik baca" in o.locator("main").inner_text()))
        o.goto(f"{APP}/workspaces/{public_id}")
        o.wait_for_timeout(5000)
        say("outsider page: " + o.locator("main").inner_text()[:260].replace(chr(10), " | "))
        shot(outsider, "a1-outsider-reads-public")
        upload_buttons = {b.inner_text().strip(): b.is_enabled() for b in o.get_by_role("button").all() if b.is_visible() and b.inner_text().strip() in ("Pilih file", "Tempel link", "Tulis catatan")}
        say(f"outsider upload buttons (name: enabled): {upload_buttons}")
        request = o.get_by_role("button", name="Minta akses edit")
        if request.count():
            request.click()
            o.wait_for_timeout(2500)
            say("after request: " + " | ".join(t for t in [s.inner_text() for s in o.get_by_role("status").all()] if t)[:200])
            shot(outsider, "a2-outsider-requested")
        page.goto(f"{APP}/workspaces/{public_id}/team")
        page.get_by_role("tab", name="Anggota").click()
        page.wait_for_timeout(3000)
        panel = page.locator("main [role=tabpanel]").first
        say("owner sees requests: " + panel.inner_text()[:300].replace(chr(10), " | "))
        shot(owner, "a3-owner-requests")
        approve = panel.get_by_role("button", name="Setujui")
        if approve.count():
            approve.first.click()
            page.wait_for_timeout(2500)
            o.reload()
            o.wait_for_timeout(5000)
            say("outsider after approval: " + " | ".join(t for t in [s.inner_text() for s in o.get_by_role("status").all()] if t)[:200] + " / role line: " + o.locator("main").inner_text()[:160].replace(chr(10), " | "))
            shot(outsider, "a4-outsider-approved")
    browser.close()
(HERE / f"report-n{count}.txt").write_text("\n".join(report), encoding="utf-8")
