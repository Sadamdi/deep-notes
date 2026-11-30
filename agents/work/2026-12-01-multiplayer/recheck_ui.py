"""Rechecks on the LOCAL app the three items the production run flagged: Ringkas in notes (clicked by its exact
name this time), the task list right after creating a task, and a new comment inside the comment dialog."""
import json
import pathlib
import re
import time

from playwright.sync_api import sync_playwright

APP = "http://localhost:5173"
SHOTS = pathlib.Path(__file__).parent / "shots"
email, password = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)[0]

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": email, "password": password}), headers={"content-type": "application/json"})
    notebook = next(n["id"] for n in context.request.get(f"{APP}/api/v1/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
    page = context.new_page()
    page.set_default_timeout(120_000)

    # 1. Ringkas in notes
    page.goto(f"{APP}/workspaces/{notebook}/notes")
    page.locator("#note-body").wait_for()
    page.locator("#note-title").fill("Ringkasan uji")
    page.locator("#note-body").fill("Topologi bintang memakai switch pusat. Jika satu kabel putus hanya satu perangkat yang terputus, tetapi jika switch rusak seluruh jaringan putus.")
    page.get_by_role("button", name="Ringkas", exact=True).click()
    page.get_by_text(re.compile("Hasil dari sumber terpilih|Belum ditemukan di sumber")).first.wait_for(timeout=120_000)
    panel = page.get_by_label("Bantuan belajar dari catatan")
    print("ringkas:", panel.inner_text()[-300:].replace("\n", " | "))
    page.screenshot(path=str(SHOTS / "x1-notes-ringkas.png"), full_page=True)

    # 2. task list refresh
    page.goto(f"{APP}/workspaces/{notebook}/team")
    page.get_by_role("tab", name="Tugas").click()
    page.get_by_role("button", name="Tambah tugas").click()
    dialog = page.get_by_role("dialog")
    topic = f"Uji tugas {int(time.time()) % 10000}"
    dialog.locator("#assignment-topic").fill(topic)
    dialog.get_by_role("button", name="Buat tugas").click()
    page.wait_for_timeout(800)
    print("task without member, dialog still open:", page.get_by_role("dialog").count() == 1)
    dialog.locator("#assignment-assignee").select_option(index=1)
    dialog.get_by_role("button", name="Buat tugas").click()
    page.get_by_text(topic).first.wait_for(timeout=10_000)
    print("task visible without reload:", True)
    page.screenshot(path=str(SHOTS / "x2-task-list.png"))

    # 3. comment dialog
    page.goto(f"{APP}/home")
    post = page.locator("main article").first
    post.wait_for()
    post.get_by_role("button").filter(has_text="Balas").first.click()
    dialog = page.get_by_role("dialog")
    text = f"Komentar uji {int(time.time()) % 10000}"
    dialog.locator("input").first.fill(text)
    dialog.get_by_role("button", name="Kirim tanggapan").click()
    dialog.get_by_text(text).wait_for(timeout=10_000)
    print("comment visible in the open dialog:", True)
    page.screenshot(path=str(SHOTS / "x3-comment.png"))
    browser.close()
