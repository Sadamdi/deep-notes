"""Searches DOAJ for open-access articles per field and keeps those hosted by MDPI, whose articles are all CC BY 4.0
and whose PDFs can be downloaded directly. Usage: python search_doaj.py queries.json"""
import json, sys, time, urllib.parse, urllib.request
QUERIES = json.loads(open(sys.argv[1], encoding="utf-8").read())
for field, q in QUERIES.items():
    query = f"({q}) AND bibjson.year:[2019 TO 2025]"
    url = "https://doaj.org/api/search/articles/" + urllib.parse.quote(query) + "?pageSize=60"
    for attempt in range(3):
        try:
            data = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"user-agent": "DeepNotesLibraryBuilder/1.0"}), timeout=120))
            break
        except Exception as error:
            print("  retry", error); time.sleep(3)
    else:
        continue
    hits = []
    for r in data.get("results", []):
        b = r["bibjson"]
        links = [l.get("url", "") for l in b.get("link", []) if "mdpi.com" in l.get("url", "")]
        if links:
            hits.append((b.get("year"), b.get("journal", {}).get("title", "")[:30], b.get("title", "")[:100], links[0]))
    print(f"== {field}: {data.get('total')} total, {len(hits)} MDPI")
    for h in hits[:6]:
        print("  ", " | ".join(str(x) for x in h))
