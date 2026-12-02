"""UI check of the material library ("Rak materi") on the LOCAL app with the fourth local test account:
browse and search the shelves, create a workspace from a whole field and ask Bubi about it, create one from materials
picked across fields, add a material from the workspace sources panel, and look at the phone layout.
Screenshots go to agents/library/shots. Usage: python library_ui.py"""
import json
import pathlib
import re
import time

from playwright.sync_api import sync_playwright

APP = "http://localhost:5173"
SHOTS = pathlib.Path(__file__).parent / "shots"
SHOTS.mkdir(exist_ok=True)
accounts = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)
email, password = accounts[3]
report: list[str] = []


def say(line: str):
    print(line, flush=True)
    report.append(line)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    context.add_init_script("localStorage.setItem('deep-notes:world-tour-done', '1')")
    context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": email, "password": password}), headers={"content-type": "application/json"})
    page = context.new_page()
    page.set_default_timeout(60_000)
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append("pageerror " + str(e)[:160]))
    page.on("console", lambda m: m.type == "error" and errors.append("console " + m.text[:160]))
    page.on("response", lambda r: "/api/" in r.url and r.status >= 400 and errors.append(f"HTTP {r.status} {r.request.method} {r.url.split('/api/v1')[-1][:80]}"))

    # entry points
    page.goto(f"{APP}/workspaces")
    page.wait_for_timeout(2000)
    say(f"workspaces page has Rak materi link: {page.get_by_role('link', name='Rak materi').count()}")
    page.get_by_role("link", name="Rak materi").first.click()
    page.wait_for_url(re.compile(r"/library$"))
    page.get_by_role("heading", name="Mulai belajar dari rak").wait_for()
    page.wait_for_timeout(1500)
    shelves = page.locator("main section h2").all_inner_texts()
    say(f"shelves: {len(shelves)}: {shelves[:6]} ...")
    page.screenshot(path=str(SHOTS / "lib-1-desktop.png"))
    page.screenshot(path=str(SHOTS / "lib-1-desktop-full.png"), full_page=True)

    # search and field filter
    page.get_by_label("Cari materi di rak").fill("hipertensi")
    page.wait_for_timeout(500)
    say(f"search 'hipertensi': {page.locator('main article h3').all_inner_texts()}")
    page.get_by_label("Cari materi di rak").fill("")
    page.get_by_role("group", name="Pilih bidang").get_by_role("button", name="Arsitektur").click()
    page.wait_for_timeout(500)
    say(f"field Arsitektur: {page.locator('main section h2').all_inner_texts()} items {page.locator('main article h3').all_inner_texts()}")
    page.screenshot(path=str(SHOTS / "lib-2-arsitektur.png"))

    # a workspace from a whole field
    started = time.time()
    page.get_by_role("button", name="Buat workspace dari rak ini").first.click()
    page.wait_for_url(re.compile(r"/workspaces/[0-9a-f-]{36}$"), timeout=60_000)
    notebook = page.url.rsplit("/", 1)[-1]
    say(f"workspace created in {time.time() - started:.1f}s: {page.locator('main h1').first.inner_text()}")
    page.wait_for_timeout(1500)
    page.screenshot(path=str(SHOTS / "lib-3-workspace-processing.png"))
    for _ in range(90):
        sources = context.request.get(f"{APP}/api/v1/notebooks/{notebook}/sources").json()["data"]
        if all(s["status"] != "processing" for s in sources):
            break
        time.sleep(3)
    say(f"sources after {time.time() - started:.0f}s: {[(s['title'][:40], s['status'], s['pageCount'], s['chunkCount']) for s in sources]}")
    page.reload()
    page.wait_for_timeout(3000)
    page.screenshot(path=str(SHOTS / "lib-4-workspace-ready.png"))
    ask = page.get_by_placeholder(re.compile("Tanyakan sesuatu"))
    if ask.count():
        ask.first.fill("Apa itu arsitektur vernakular dan apa contohnya di Indonesia?")
        page.get_by_role("button", name="Tanyakan").first.click()
        page.wait_for_timeout(25_000)
        text = page.locator("main").inner_text()
        hit = re.search(r"(Jawaban|vernakular).{0,300}", text, re.S)
        say("answer snippet: " + (hit.group(0)[:300].replace("\n", " | ") if hit else text[:300].replace("\n", " | ")))
        page.screenshot(path=str(SHOTS / "lib-5-answer.png"), full_page=True)

    # a workspace from materials picked across fields
    page.goto(f"{APP}/library")
    page.get_by_role("heading", name="Mulai belajar dari rak").wait_for()
    page.get_by_label(re.compile(r"^Pilih Python")).check()
    page.get_by_label(re.compile(r"^Pilih Kecerdasan buatan")).check()
    page.wait_for_timeout(400)
    say("selection bar: " + page.get_by_role("region", name="Materi terpilih").inner_text().replace("\n", " | "))
    page.screenshot(path=str(SHOTS / "lib-6-selection.png"))
    page.get_by_role("region", name="Materi terpilih").get_by_role("button", name="Buat workspace").click()
    page.get_by_label(re.compile("Judul workspace")).fill("Belajar Python dan AI")
    page.get_by_role("button", name=re.compile(r"Buat dengan 2 materi")).click()
    page.wait_for_url(re.compile(r"/workspaces/[0-9a-f-]{36}$"), timeout=60_000)
    say(f"picked workspace: {page.locator('main h1').first.inner_text()}")

    # add from the sources panel of that workspace
    page.wait_for_timeout(1500)
    page.get_by_role("button", name="Rak materi").first.click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_role("heading", name="Ambil dari rak materi").wait_for()
    page.wait_for_timeout(800)
    owned = dialog.get_by_text("Sudah ada").count()
    dialog.get_by_label("Cari materi di rak").fill("kriptografi")
    page.wait_for_timeout(400)
    dialog.get_by_label(re.compile(r"^Pilih Kriptografi")).check()
    page.screenshot(path=str(SHOTS / "lib-7-picker.png"))
    dialog.get_by_role("button", name=re.compile(r"Tambahkan 1 materi")).click()
    page.wait_for_timeout(2500)
    status = [t for t in page.get_by_role("status").all_inner_texts() if "rak" in t]
    say(f"picker: owned badges before search {owned}; message {status}")
    page.screenshot(path=str(SHOTS / "lib-8-after-picker.png"))

    # phone
    phone = context.new_page()
    phone.set_viewport_size({"width": 390, "height": 844})
    phone.goto(f"{APP}/library")
    phone.get_by_role("heading", name="Mulai belajar dari rak").wait_for()
    phone.wait_for_timeout(1500)
    say(f"phone overflow: {phone.evaluate('document.documentElement.scrollWidth > innerWidth + 2')}")
    phone.screenshot(path=str(SHOTS / "lib-9-phone.png"))
    phone.get_by_label(re.compile(r"^Pilih Hukum perdata")).check()
    phone.wait_for_timeout(400)
    phone.screenshot(path=str(SHOTS / "lib-10-phone-selection.png"))
    phone.goto(f"{APP}/workspaces/new")
    phone.wait_for_timeout(1500)
    say(f"new-workspace page links to the shelf: {phone.get_by_role('link', name=re.compile('Belum punya materi')).count()}")
    phone.screenshot(path=str(SHOTS / "lib-11-phone-new.png"))
    say(f"errors ({len(errors)}): {errors[:10]}")
    browser.close()
(pathlib.Path(__file__).parent / "library_ui.txt").write_text("\n".join(report), encoding="utf-8")
