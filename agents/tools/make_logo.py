"""Deep Notes logo: one flat colour, fat geometric letters that overlap with a paper gap, and the "o" is a
jellyfish whose long tentacle runs under the word. Writes SVG files, PNG previews and the animation as MP4.

Usage: python agents/tools/make_logo.py <output folder> [--web frontend/public]
--web writes the app assets: a see-through one-colour wordmark (used as a CSS mask) and the favicon.
"""
import pathlib
import subprocess
import sys

from playwright.sync_api import sync_playwright

INK, PAPER = "#163B4A", "#FFF9F8"
GAP = 8  # width of the paper-coloured edge that separates overlapping shapes


def disc(cx, cy, r):
    return f"M{cx - r} {cy}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 {-2 * r} 0Z"


# name: (outline, counters cut out of it, width); x-height 200..400, each glyph starts at x = 0
GLYPHS = {
    "d": ("M100 200C119 200 137 205 152 215V112H208V400H100C45 400 0 355 0 300S45 200 100 200Z", disc(104, 300, 25), 208),
    "e": ("M100 200C155 200 200 245 200 300V320H116C122 342 144 350 166 340L192 376C168 393 138 400 108 400C46 400 0 357 0 300S45 200 100 200Z",
          "M60 284C62 242 138 242 140 284Z", 196),
    "p": ("M0 200H108C163 200 208 245 208 300S163 400 108 400C89 400 71 395 56 385V485H0Z", disc(104, 300, 25), 208),
    "n": ("M0 400V300C0 245 45 200 100 200S200 245 200 300V400H126V314C126 280 74 280 74 314V400Z", "", 200),
    "t": ("M0 150L76 130V208H132V268H76V312C76 336 96 344 132 332V394C114 399 98 402 82 402C30 402 0 372 0 322Z", "", 132),
    "s": ("M172 222L144 272C122 260 80 252 78 266C76 280 184 276 184 338C184 382 142 402 92 402C58 402 26 394 4 380L32 326C60 344 108 353 110 338C112 320 8 328 8 264C8 220 50 198 98 198C125 198 152 207 172 222Z", "", 184),
}


def shape(d, ink, paper, holes=""):
    return (f'<path d="{d}" fill="{paper}" stroke="{paper}" stroke-width="{GAP * 2}" stroke-linejoin="round"/>'
            f'<path d="{d}{holes}" fill="{ink}" fill-rule="evenodd"/>')


def word(text, x, y, ink, paper, animated, start, overlap=6):
    out = []
    for i, name in enumerate(text):
        d, holes, width = GLYPHS[name]
        motion = f' class="rise" style="animation-delay:{start + i * 0.09:.2f}s"' if animated else ""
        out.append(f'<g transform="translate({x} {y})"><g{motion}>{shape(d, ink, paper, holes)}</g></g>')
        x += width - overlap
    return "".join(out), x


BELL = ("M0 290C0 205 55 148 125 148S250 205 250 290C250 332 232 360 208 360C190 360 178 348 170 334"
        "C161 356 146 370 125 370S89 356 80 334C72 348 60 360 42 360C18 360 0 332 0 290Z")
# two short curling tentacles and one long striped one that runs to the right, under the next letters
SHORT = "M50 348C84 378 40 408 64 442C74 456 90 462 104 454C88 440 96 424 108 406C124 380 110 360 100 350Z"
MIDDLE = "M108 360C146 394 106 424 134 466C146 482 166 488 182 478C160 464 162 444 172 426C188 394 172 366 156 352Z"
TAIL = ("M168 340C190 400 212 436 282 448C382 466 468 408 566 424C612 432 642 446 676 430"
        "C660 482 598 498 540 486C452 468 382 530 270 508C180 490 140 420 140 356Z")
STRIPES = ("M468 400L448 524", "M538 400L526 520", "M606 408L604 520")


def jelly(x, y, ink, paper, animated):
    a = (lambda name: f' class="{name}"') if animated else (lambda name: "")
    cuts = "".join(f'<path d="{d}" stroke="{paper}" stroke-width="16"/>' for d in STRIPES)
    return (f'<g transform="translate({x} {y})"><g{a("tail")}>{shape(TAIL, ink, paper)}{cuts}</g>'
            f'<g{a("swim")}><g{a("wave")}>{shape(SHORT, ink, paper)}</g><g{a("wave two")}>{shape(MIDDLE, ink, paper)}</g>'
            f'<g{a("bell")}>{shape(BELL, ink, paper, disc(125, 262, 31))}</g></g></g>')


def arc_text(x, y, ink, animated):
    motion = ' class="arc"' if animated else ""
    return (f'<g transform="translate({x} {y})"><g{motion}><path id="curve" d="M0 112C75 22 265 8 372 98" fill="none"/>'
            f'<text font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="34" letter-spacing="6" fill="{ink}">'
            f'<textPath href="#curve" startOffset="50%" text-anchor="middle">STUDY TOGETHER</textPath></text></g></g>')


def horizontal(ink, paper, animated=False):
    first, x = word("deep", 40, 0, ink, paper, animated, 0.05)
    n, x = word("n", x + 40, 0, ink, paper, animated, 0.45)
    jx = x - 4
    after = jx + 240
    rest, end = word("tes", after, 0, ink, paper, animated, 0.65)
    # drawn after the jellyfish, so the letters sit on top of its long tentacle
    return first + n + jelly(jx, 0, ink, paper, animated) + rest + arc_text(after + 146, 52, ink, animated), end + 70


def stacked(ink, paper, animated=False):
    top, _ = word("deep", 70, -130, ink, paper, animated, 0.05)
    n, x = word("n", 40, 190, ink, paper, animated, 0.45)
    jx = x - 4
    rest, end = word("tes", jx + 240, 190, ink, paper, animated, 0.65)
    return top + n + jelly(jx, 190, ink, paper, animated) + rest, end + 40


ANIMATION = """<style>
.rise{animation:rise .7s cubic-bezier(.16,1.45,.35,1) both}
.swim{animation:swim 1.15s cubic-bezier(.2,.9,.25,1) .55s both,bob 2.8s ease-in-out 2s infinite}
.bell{transform-origin:125px 270px;animation:pulse 1.15s ease-in-out .55s both,breathe 2.8s ease-in-out 2s infinite}
.wave{transform-origin:80px 350px;animation:wave 1.4s ease-in-out infinite}
.two{transform-origin:135px 360px;animation-delay:-.7s}
.tail{animation:unroll .85s cubic-bezier(.6,0,.2,1) 1.25s both}
.arc{animation:fade .6s ease-out 1.85s both}
@keyframes rise{from{opacity:0;transform:translateY(150px) scaleY(.6)}to{opacity:1;transform:none}}
@keyframes swim{0%{opacity:0;transform:translateY(330px)}15%{opacity:1}45%{transform:translateY(-46px)}65%{transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes pulse{0%,28%{transform:scale(.74,1.28)}55%{transform:scale(1.16,.84)}78%{transform:scale(.95,1.06)}to{transform:none}}
@keyframes breathe{50%{transform:scale(1.05,.94)}}
@keyframes bob{50%{transform:translateY(-12px)}}
@keyframes wave{0%,100%{transform:rotate(6deg)}50%{transform:rotate(-6deg)}}
@keyframes unroll{from{clip-path:inset(-20% 100% -20% -5%)}to{clip-path:inset(-20% -5% -20% -5%)}}
@keyframes fade{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>"""


def svg(body, box, background=None, animated=False):
    x, y, w, h = box
    bg = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{background}"/>' if background else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" role="img" aria-label="Deep Notes">'
            f'{ANIMATION if animated else ""}{bg}{body}</svg>')


def web_wordmark():
    """The wordmark without the small slogan, with real holes between overlapping shapes, so it works on any colour."""
    pieces = []  # (translate x, outline, counters, stripes) in drawing order

    def letters(text, x):
        for name in text:
            d, holes, width = GLYPHS[name]
            pieces.append((x, d, holes, ()))
            x += width - 6
        return x

    x = letters("deep", 40)
    x = letters("n", x + 40)
    jx = x - 4
    pieces.extend([(jx, TAIL, "", STRIPES), (jx, SHORT, "", ()), (jx, MIDDLE, "", ()), (jx, BELL, disc(125, 262, 31), ())])
    end = letters("tes", jx + 240)
    defs, body = [], []
    for i, (px, d, holes, stripes) in enumerate(pieces):
        cut = "".join(f'<path transform="translate({lx} 0)" d="{ld}" fill="#000" stroke="#000" stroke-width="{GAP * 2}" stroke-linejoin="round"/>'
                      for lx, ld, _, _ in pieces[i + 1:])
        cut += "".join(f'<path transform="translate({px} 0)" d="{s}" stroke="#000" stroke-width="16"/>' for s in stripes)
        defs.append(f'<mask id="m{i}" maskUnits="userSpaceOnUse" x="0" y="0" width="2200" height="620"><rect width="2200" height="620" fill="#fff"/>{cut}</mask>')
        body.append(f'<g mask="url(#m{i})"><path transform="translate({px} 0)" d="{d}{holes}" fill="{INK}" fill-rule="evenodd"/></g>')
    box = (34, 106, end - 22, 428)
    print("web wordmark ratio", box[2], "/", box[3])
    return svg(f'<defs>{"".join(defs)}</defs>{"".join(body)}', box)


def main():
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    files = {}
    for suffix, ink, paper, animated in (("", INK, PAPER, False), ("-dark", PAPER, INK, False), ("-animated", INK, PAPER, True)):
        body, width = horizontal(ink, paper, animated)
        files[f"logo{suffix}.svg"] = svg(body, (0, 40, width, 520), paper, animated)
        body, width = stacked(ink, paper, animated)
        files[f"logo-stacked{suffix}.svg"] = svg(body, (0, -50, width, 790), paper, animated)
    icon = (shape(SHORT, PAPER, INK) + shape(MIDDLE, PAPER, INK)
            + shape("M168 340C190 400 212 436 250 442C246 482 214 492 188 478C152 458 140 410 140 356Z", PAPER, INK)
            + shape(BELL, PAPER, INK, disc(125, 262, 31)))
    files["icon.svg"] = svg(icon, (-65, 125, 380, 380), INK)
    if "--web" in sys.argv:
        web = pathlib.Path(sys.argv[sys.argv.index("--web") + 1]) / "assets"
        (web / "deep-notes-logo.svg").write_text(web_wordmark(), encoding="utf-8")
        rounded = f'<rect x="-65" y="125" width="380" height="380" rx="84" fill="{INK}"/>' + icon
        (web / "favicon.svg").write_text(svg(rounded, (-65, 125, 380, 380)), encoding="utf-8")
    for name, text in files.items():
        (out / name).write_text(text, encoding="utf-8")
    sheet = (f'<body style="margin:0;background:{PAPER};width:1400px">'
             f'<div style="padding:30px 40px">{files["logo.svg"]}</div><div style="padding:30px 40px;background:{INK}">{files["logo-dark.svg"]}</div>'
             f'<div style="display:flex;align-items:center;gap:50px;padding:30px 40px"><div style="width:560px">{files["logo-stacked.svg"]}</div>'
             f'<div style="width:260px">{files["icon.svg"]}</div><div style="width:72px">{files["icon.svg"]}</div><div style="width:280px">{files["logo.svg"]}</div></div></body>')
    frames = out / "_frames"
    frames.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 700})
        page.set_content(sheet)
        page.screenshot(path=str(out / "preview.png"), full_page=True)
        body, width = horizontal(PAPER, INK, True)
        dark = svg(body, (0, 40, width, 520), INK, True)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        for prefix, paper, art in (("", PAPER, files["logo-animated.svg"]), ("d", INK, dark)):
            page.set_content(f'<body style="margin:0;height:1080px;display:flex;align-items:center;justify-content:center;background:{paper}">'
                             f'<div style="width:1640px">{art}</div></body>')
            for i in range(4 * 30):  # frame by frame, so the video is smooth regardless of machine speed
                page.evaluate("t => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t; })", i * 1000 / 30)
                page.screenshot(path=str(frames / f"{prefix}{i:03}.png"))
        browser.close()

    def run(*args):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)

    source = str(frames / "%03d.png")
    run("-framerate", "30", "-i", source, "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", str(out / "logo-animation.mp4"))
    run("-framerate", "30", "-i", str(frames / "d%03d.png"), "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", str(out / "logo-animation-dark.mp4"))
    run("-framerate", "30", "-i", source, "-vf", "select='eq(n,8)+eq(n,22)+eq(n,29)+eq(n,40)+eq(n,52)+eq(n,100)',scale=640:360,tile=2x3:padding=6:color=gray",
        "-frames:v", "1", str(out / "animation-frames.png"))
    for frame in frames.iterdir():
        frame.unlink()
    frames.rmdir()
    print("written to", out)


if __name__ == "__main__":
    main()
