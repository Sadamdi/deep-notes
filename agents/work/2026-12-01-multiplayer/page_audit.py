"""Walks every app page on the LOCAL app at desktop and phone size and reports: a way back (a "Kembali"
link or button, or the workspace tab bar), browser errors, horizontal overflow, and buttons covered by another
element (the Bubi buddy for example). Screenshots go to shots/audit-*.png.
Usage: python page_audit.py"""
import json
import pathlib
import re

from playwright.sync_api import sync_playwright

APP = "http://localhost:5173"
SHOTS = pathlib.Path(__file__).parent / "shots"
SHOTS.mkdir(exist_ok=True)
email, password = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)[0]

COVERED = """() => {
  const out = [];
  for (const el of document.querySelectorAll('main button, main a[href]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(x, y);
    if (top && !el.contains(top) && !top.contains(el)) {
      const cover = top.closest('aside, [role=dialog], header, nav');
      out.push((el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30) + ' <- ' + (cover ? (cover.getAttribute('aria-label') || cover.tagName) : top.tagName));
    }
  }
  return out;
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    context.add_init_script("localStorage.setItem('deep-notes:world-tour-done', '1')")
    context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": email, "password": password}), headers={"content-type": "application/json"})
    nb = next(n["id"] for n in context.request.get(f"{APP}/api/v1/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
    sources = context.request.get(f"{APP}/api/v1/notebooks/{nb}/sources").json()["data"]
    me = context.request.get(f"{APP}/api/v1/auth/me").json()["data"]
    quizzes = context.request.get(f"{APP}/api/v1/notebooks/{nb}/quizzes").json()["data"]
    routes = ["/home", "/workspaces", "/workspaces/new", "/discover", "/game", "/studio", "/profile", "/friends", "/account", f"/users/{me['id']}",
              f"/workspaces/{nb}", f"/workspaces/{nb}/companion", f"/workspaces/{nb}/team", f"/workspaces/{nb}/notes", f"/workspaces/{nb}/discussion",
              f"/workspaces/{nb}/class", f"/workspaces/{nb}/world", f"/workspaces/{nb}/visualization", f"/workspaces/{nb}/sources/{sources[0]['id']}/map",
              f"/game/{nb}", "/publications"]
    if quizzes:
        routes.append(f"/game/{nb}/quizzes/{quizzes[0]['id']}")
    for size, viewport in (("desk", {"width": 1440, "height": 900}), ("phone", {"width": 390, "height": 844})):
        page = context.new_page()
        page.set_viewport_size(viewport)
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)[:120]))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text[:120]))
        for route in routes:
            errors.clear()
            page.goto(APP + route)
            page.wait_for_timeout(3500)
            main = page.locator("main").first
            text = main.inner_text() if main.count() else ""
            back = bool(re.search(r"Kembali|Workspace saya|Jelajah\b", text)) or page.get_by_role("navigation", name="Bagian workspace").count() > 0
            overflow = page.evaluate("document.documentElement.scrollWidth > innerWidth + 2")
            covered = page.evaluate(COVERED)
            name = re.sub(r"[^a-z0-9]+", "-", route.lower()).strip("-")[:40]
            page.screenshot(path=str(SHOTS / f"audit-{size}-{name}.png"))
            flags = []
            if not back and route.count("/") > 1:
                flags.append("NO-BACK")
            if overflow:
                flags.append("OVERFLOW")
            if covered:
                flags.append(f"COVERED {covered[:3]}")
            if errors:
                flags.append(f"ERRORS {errors[:2]}")
            print(f"{size:5} {route[:60]:60} {' | '.join(flags) or 'ok'}", flush=True)
        page.close()
    browser.close()
