"""Finds open-access review articles under CC BY for each field through the Europe PMC search API, most cited first.
Usage: python search_journals.py   (prints candidates; the chosen ones go into catalog.json by hand)"""
import json, sys, urllib.parse, urllib.request
QUERIES = json.loads(open(sys.argv[1], encoding="utf-8").read()) if len(sys.argv) > 1 else {}
API = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
for field, q in QUERIES.items():
    query = f'({q}) AND OPEN_ACCESS:y AND LICENSE:"cc by" AND PUB_YEAR:[2018 TO 2025] AND HAS_PDF:y'
    url = API + "?" + urllib.parse.urlencode({"query": query, "format": "json", "pageSize": 6, "sort": "CITED desc", "resultType": "core"})
    for attempt in range(4):
        try:
            data = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"user-agent": "DeepNotesLibraryBuilder/1.0"}), timeout=120))
            break
        except Exception as error:  # the API times out now and then
            print(f"  retry {attempt + 1}: {error}")
    else:
        continue
    print(f"== {field}: {data.get('hitCount')}")
    for r in data.get("resultList", {}).get("result", []):
        print(f"  {r.get('pmcid')} | {r.get('license')} | {r.get('pubYear')} | cited {r.get('citedByCount')} | {r.get('journalInfo', {}).get('journal', {}).get('title', '')[:40]} | {r.get('title', '')[:110]}")
