"""Times the companion answer on the LOCAL app for a nonsense question and a real one.
Usage: python companion_time.py"""
import pathlib, re, time, requests
APP = "http://localhost:5173/api/v1"
email, password = re.findall(r"^(\S+@example\.com) \| (\S+)", (next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".git").exists()) / "docs/local/TESTING_ACCOUNTS.local.md").read_text(encoding="utf-8"), re.M)[0]
s = requests.Session()
s.post(f"{APP}/auth/login", json={"email": email, "password": password}).raise_for_status()
nb = next(n["id"] for n in s.get(f"{APP}/notebooks").json()["data"] if n["title"] == "Computer Networks - study group")
for q in ("testeststes", "Apa itu topologi bintang?"):
    t = time.time()
    r = s.post(f"{APP}/notebooks/{nb}/companion/explain", json={"question": q, "style": "teacher", "level": "normal"}, timeout=600)
    body = r.json()
    perf = (body.get("data") or {}).get("performance") or {}
    print(f"{q!r}: HTTP {r.status_code} in {time.time() - t:.1f}s grounded={perf.get('grounded')} beats={len(perf.get('beats') or [])} {str(body.get('error') or '')[:120]}", flush=True)
