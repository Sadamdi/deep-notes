"""Screenshots the 3D Bubi on the local app (home buddy, room, class) next to the 2D mascot for comparison.
Usage: python compare.py [prefix]. Needs the local app on :5173 and docs/local/TESTING_ACCOUNTS.local.md."""
import json
import pathlib
import re
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

APP = "http://localhost:5173"
OUT = pathlib.Path(__file__).parent / "outputs"
OUT.mkdir(exist_ok=True)
prefix = sys.argv[1] if len(sys.argv) > 1 else "new"
account = re.search(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"])
    context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    context.add_init_script("localStorage.setItem('deep-notes:bubi3d', 'on'); localStorage.setItem('deep-notes:world-tour-done', '1'); localStorage.setItem('deep-notes:quality', 'high')")
    context.request.post(f"{APP}/api/v1/auth/login", data=json.dumps({"email": account[1], "password": account[2]}), headers={"content-type": "application/json"})
    notebook = next(n["id"] for n in context.request.get(f"{APP}/api/v1/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(60_000)
    page.goto(f"{APP}/home")
    page.wait_for_timeout(5000)
    canvas = page.locator("canvas").last
    box = canvas.bounding_box()
    if box:
        page.screenshot(path=str(OUT / f"{prefix}-buddy.png"), clip={"x": box["x"] - 20, "y": box["y"] - 20, "width": box["width"] + 40, "height": box["height"] + 40})
    page.goto(f"{APP}/workspaces/{notebook}/world")
    page.get_by_role("button", name="Layar penuh").click()
    page.wait_for_timeout(5000)
    page.screenshot(path=str(OUT / f"{prefix}-room.png"))
    page.get_by_role("navigation", name="Pergi ke").get_by_role("button", name="Papan tulis").click()
    page.wait_for_timeout(5000)
    page.screenshot(path=str(OUT / f"{prefix}-class.png"))
    browser.close()

two_d = Image.open(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()).parent / "_work/bubi2d/idle-big.png").convert("RGB")
shots = [Image.open(OUT / f"{prefix}-{name}.png").convert("RGB") for name in ("buddy", "room", "class") if (OUT / f"{prefix}-{name}.png").exists()]
row = [two_d] + shots
height = 420
row = [im.resize((int(im.width * height / im.height), height)) for im in row]
sheet = Image.new("RGB", (sum(im.width for im in row) + 10 * len(row), height), "white")
x = 0
for im in row:
    sheet.paste(im, (x, 0))
    x += im.width + 10
sheet.save(OUT / f"{prefix}-sheet.png")
print("errors", errors[:3])
