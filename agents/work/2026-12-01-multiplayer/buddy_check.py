"""Checks on the LOCAL app that the Bubi buddy and its speech bubble stay inside the navigation rail column on wide
screens of several heights, and that the companion page shows its back link and a cancel button while waiting.
Usage: python buddy_check.py"""
import json, pathlib, re
from playwright.sync_api import sync_playwright
APP = "http://localhost:5173"
SHOTS = pathlib.Path(__file__).parent / "shots"
email, password = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)[0]
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    context = browser.new_context()
    context.add_init_script("localStorage.setItem('deep-notes:world-tour-done', '1'); localStorage.removeItem('deep-notes:bubi-buddy-hidden')")
    context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": email, "password": password}), headers={"content-type": "application/json"})
    nb = next(n["id"] for n in context.request.get(f"{APP}/api/v1/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
    page = context.new_page()
    for w, h in ((1910, 845), (1440, 900), (1280, 720), (1024, 768)):
        page.set_viewport_size({"width": w, "height": h})
        page.goto(f"{APP}/workspaces/{nb}")
        page.wait_for_timeout(2500)
        bubble = page.locator("aside[aria-label='Bubi, teman belajar'] p")
        box = bubble.bounding_box() if bubble.count() else None
        main_left = page.evaluate("document.querySelector('main').getBoundingClientRect().left")
        hit = page.evaluate("""() => { const p = document.querySelector("aside[aria-label='Bubi, teman belajar'] p"); if (!p) return []; const r = p.getBoundingClientRect(); const out = [];
          for (const el of document.querySelectorAll('main button, main a[href]')) { const b = el.getBoundingClientRect(); if (b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) out.push((el.innerText || '').trim().slice(0, 30)); } return out; }""")
        page.screenshot(path=str(SHOTS / f"buddy-{w}x{h}.png"))
        print(f"{w}x{h}: bubble={box and {k: round(v) for k, v in box.items()}} main.left={round(main_left)} overlaps={hit}", flush=True)
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto(f"{APP}/workspaces/{nb}/companion")
    page.wait_for_timeout(2500)
    print("companion back link:", page.get_by_role("link", name="Kembali ke workspace").count())
    page.get_by_label("Apa yang ingin kamu pahami?").fill("testeststes")
    page.get_by_role("button", name="Minta penjelasan").click()
    page.wait_for_timeout(800)
    print("cancel while waiting:", page.get_by_role("button", name="Batalkan").count())
    page.get_by_role("button", name="Batalkan").click()
    page.wait_for_timeout(500)
    print("after cancel, ask button back:", page.get_by_role("button", name="Minta penjelasan").count(), "error shown:", page.get_by_role("alert").count())
    page.get_by_role("button", name="Minta penjelasan").click()
    page.get_by_role("heading", name=re.compile("Topik belum ditemukan|Penjelasan dari materi")).wait_for(timeout=120_000)
    print("answer after retry:", page.get_by_role("heading", name=re.compile("Topik belum ditemukan|Penjelasan dari materi")).inner_text())
    page.screenshot(path=str(SHOTS / "companion-notfound.png"))
    page.goto(f"{APP}/workspaces/{nb}/team")
    page.wait_for_timeout(2500)
    print("team back link:", page.get_by_role("link", name="Kembali ke workspace").count())
    browser.close()
