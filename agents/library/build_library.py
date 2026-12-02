"""Builds the Deep Notes material library ("Rak materi") from catalog_input.json.

For every item it downloads the PDF (Indonesian Wikipedia through its PDF export, journal articles from the publisher),
checks the licence, extracts the text page by page (so citations keep page numbers), drops reference lists, and writes
  backend/library/catalog.json        fields, items, licence and attribution
  backend/library/items/<id>.json     {"pages": [{"page": n, "text": "..."}]}
Downloads are cached in agents/library/.cache (not committed). Only openly licensed material is accepted:
Wikipedia is CC BY-SA 4.0, every journal item must state a Creative Commons Attribution licence in its own text.
Usage: python build_library.py [field-id ...]
"""
import hashlib
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import pymupdf

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
OUT = ROOT / "backend" / "library"
CACHE = HERE / ".cache"
UA = "Mozilla/5.0 DeepNotesLibraryBuilder/1.0"
CACHE.mkdir(exist_ok=True)
(OUT / "items").mkdir(parents=True, exist_ok=True)

REFERENCE_HEADINGS = re.compile(r"^\s*(?:\d+\.\s*)?(Referensi|Rujukan|Catatan kaki|Catatan|Daftar [Pp]ustaka|Pranala luar|Bacaan lanjutan|Lihat pula|Lihat juga|References|Bibliography|Author Contributions|Conflicts? of Interest|Funding)\s*$", re.M)


def fetch(url: str, accept: str = "*/*") -> tuple[bytes, str, str]:
    last = None
    for attempt in range(6):
        try:
            res = urllib.request.urlopen(urllib.request.Request(url, headers={"user-agent": UA, "accept": accept}), timeout=120)
            return res.read(), res.headers.get("content-type", ""), res.geturl()
        except urllib.error.HTTPError as error:
            last = error
            if error.code == 429:  # Wikipedia asks scripts to slow down
                time.sleep(int(error.headers.get("retry-after") or 0) or 20 * (attempt + 1))
                continue
            if error.code in (403, 404):
                break
            time.sleep(3 * (attempt + 1))
        except Exception as error:  # timeouts now and then
            last = error
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"{url}: {last}")


def cached(url: str, accept: str = "*/*") -> bytes:
    path = CACHE / (hashlib.sha1(url.encode()).hexdigest() + ".bin")
    if path.exists():
        return path.read_bytes()
    body, _, _ = fetch(url, accept)
    path.write_bytes(body)
    time.sleep(1)
    return body


def clean(text: str) -> str:
    text = text.replace("­", "").replace("ﬁ", "fi").replace("ﬂ", "fl")
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)  # words split over lines
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    # join lines inside a paragraph, keep blank lines and short heading-like lines
    lines = text.split("\n")
    out: list[str] = []
    for line in lines:
        line = line.strip()
        if out and line and out[-1] and not out[-1].endswith((".", ":", "?", "!")) and len(out[-1]) > 40:
            out[-1] += " " + line
        else:
            out.append(line)
    return "\n".join(out).strip()


def numbered_reference_list(raw: str) -> int | None:
    """Start of a reference list that has no heading: "1. Bates 2010, hlm. 19." followed by more numbered citations."""
    lines = raw.split("\n")
    offset = 0
    for index, line in enumerate(lines):
        if re.match(r"^\s*1\.\s", line):
            following = [candidate for candidate in lines[index:index + 14] if candidate.strip()][:10]
            numbered = sum(bool(re.match(r"^\s*\d{1,3}\.\s", candidate)) for candidate in following)
            block = "\n".join(lines[index:index + 40])
            markers = len(re.findall(r"hlm\.|doi:|ISBN|Diakses tanggal|Diarsipkan|Retrieved|et al\.|\(\d{4}\)", block))
            if numbered >= 5 and markers >= 3:
                return offset
        offset += len(line) + 1
    return None


def pdf_pages(data: bytes) -> list[dict]:
    """Text per page; stops at the reference list (searched in the raw text, before lines are joined)."""
    doc = pymupdf.open(stream=data, filetype="pdf")
    pages = []
    for index, page in enumerate(doc, start=1):
        raw = page.get_text()
        cut = REFERENCE_HEADINGS.search(raw)
        stop = bool(cut and (index > 1 or cut.start() > 400))
        at = cut.start() if stop else len(raw)
        # in two-column layouts the numbered list can come before its heading in reading order
        listed = numbered_reference_list(raw)
        if listed is not None and listed < at:
            at, stop = listed, True
        if stop:
            # wrapped citations ("1. Carretero OA ... (2000). ... doi:...") above the heading
            first = re.search(r"^\s*1\.\s", raw, re.M)
            if first and first.start() < at and len(re.findall(r"doi:|ISBN|Diakses tanggal|Diarsipkan|Retrieved|hlm\.|https?://", raw[first.start():at])) >= 2:
                at = first.start()
        text = clean(raw[:at])
        if len(text) > 80:
            pages.append({"page": index, "text": text})
        if stop:
            break
    return pages


def wiki_item(field_id: str, spec: dict) -> dict:
    title = spec["title"]
    api = "https://id.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "prop": "info|revisions", "rvprop": "ids|timestamp", "titles": title, "redirects": 1, "format": "json"})
    info = json.loads(cached(api))
    page = next(iter(info["query"]["pages"].values()))
    if "missing" in page:
        raise RuntimeError(f"Wikipedia article not found: {title}")
    canonical = page["title"]
    revision = page["revisions"][0]
    data = cached("https://id.wikipedia.org/api/rest_v1/page/pdf/" + urllib.parse.quote(canonical.replace(" ", "_"), safe=""), "application/pdf")
    if not data.startswith(b"%PDF"):
        raise RuntimeError(f"no PDF for {canonical}")
    return {
        "id": f"{field_id}--{slug(canonical)}",
        "title": canonical,
        "kind": "Ensiklopedia",
        "language": "id",
        "authors": "Kontributor Wikipedia bahasa Indonesia",
        "venue": "Wikipedia bahasa Indonesia",
        "year": int(revision["timestamp"][:4]),
        "revision": revision["revid"],
        "license": "CC BY-SA 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/deed.id",
        "summary": wiki_summary(canonical),
        "sourceUrl": f"https://id.wikipedia.org/w/index.php?title={urllib.parse.quote(canonical.replace(' ', '_'))}&oldid={revision['revid']}",
        "pages": pdf_pages(data),
    }


def shorten(text: str, limit: int = 280) -> str:
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text)).strip()
    text = text.replace("ﬁ", "fi").replace("ﬂ", "fl").replace("­", "")
    text = re.sub(r"(\w)- (\w)", r"\1\2", text)  # "pro- fession" from a line break
    text = re.sub(r"^(Abstract|Abstrak)[:.\s]*", "", text, flags=re.I)
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "…"


def wiki_summary(title: str) -> str:
    api = "https://id.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1, "exsentences": 3, "titles": title, "redirects": 1, "format": "json"})
    page = next(iter(json.loads(cached(api))["query"]["pages"].values()))
    return shorten(page.get("extract", ""))


def crossref(spec: dict) -> dict:
    """DOI, title and authors from Crossref, by DOI or by an exact title search."""
    if spec.get("doi"):
        work = json.loads(fetch("https://api.crossref.org/works/" + urllib.parse.quote(spec["doi"]), "application/json")[0])["message"]
    else:
        query = urllib.parse.urlencode({"query.bibliographic": spec["title"], "rows": 5, "select": "DOI,title,author,container-title,issued,URL"})
        items = json.loads(fetch("https://api.crossref.org/works?" + query, "application/json")[0])["message"]["items"]
        wanted = slug(spec["title"])
        work = next((item for item in items if slug((item.get("title") or [""])[0]) == wanted), None)
        if not work:
            raise RuntimeError(f"Crossref has no exact title match for {spec['title']!r}")
    names = [f"{a.get('family', '')} {''.join(part[0] for part in a.get('given', '').replace('-', ' ').split())}".strip() for a in work.get("author", [])]
    return {"doi": work["DOI"], "authors": ", ".join(names[:6]) + (", et al." if len(names) > 6 else ""), "abstract": work.get("abstract", "")}


def resolve_doi(doi: str) -> str:
    """Where doi.org sends a reader, without loading the publisher page (MDPI refuses scripted page loads)."""
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    opener = urllib.request.build_opener(NoRedirect)
    try:
        opener.open(urllib.request.Request("https://doi.org/" + doi, headers={"user-agent": UA}), timeout=60)
    except urllib.error.HTTPError as error:
        if error.code in (301, 302, 303, 307, 308):
            return error.headers["location"]
        raise
    raise RuntimeError(f"doi.org did not redirect {doi}")


def journal_item(field_id: str, spec: dict) -> dict:
    meta = crossref(spec)
    doi = meta["doi"]
    pdf_url = spec["pdf"]
    if pdf_url == "mdpi":
        landing = spec.get("landing") or resolve_doi(doi)
        pdf_url = landing.split("?")[0].rstrip("/").replace("http://", "https://") + "/pdf"
    elif pdf_url == "frontiers":
        pdf_url = f"https://www.frontiersin.org/articles/{doi}/pdf"
    data = cached(pdf_url, "application/pdf")
    if not data.startswith(b"%PDF"):
        raise RuntimeError(f"not a PDF: {pdf_url}")
    full = " ".join(page.get_text() for page in pymupdf.open(stream=data, filetype="pdf"))
    flat = re.sub(r"\s+", " ", full)
    if not re.search(r"Creative\s*Commons\s*Attribution|CC[\s-]*BY", flat, re.I):
        raise RuntimeError(f"no CC BY statement found in {pdf_url}")
    if re.search(r"NonCommercial|CC[\s-]*BY[\s-]*NC|NoDerivatives|CC[\s-]*BY[\s-]*ND", flat, re.I):
        raise RuntimeError(f"licence is not plain CC BY: {pdf_url}")
    abstract = meta["abstract"]
    if not abstract:
        found = re.search(r"Abstract[:.]?\s*(.{200,1200}?)(?:Keywords|Key words|1\.\s*Introduction|\bIntroduction\b)", flat, re.I | re.S)
        abstract = found.group(1) if found else ""
    if not abstract:
        # the longest prose paragraph on the first page is the abstract in most layouts
        first_page = pymupdf.open(stream=data, filetype="pdf")[0]
        blocks = [re.sub(r"\s+", " ", block[4]) for block in first_page.get_text("blocks")]
        prose = [block for block in blocks if len(block) > 250 and not re.search(r"Citation:|Received:|Copyright|Academic Editor|licensee|©|Correspondence|Edited by", block)]
        abstract = max(prose, key=len) if prose else ""
    return {
        "id": f"{field_id}--{slug(spec['title'])[:60]}",
        "summary": shorten(abstract),
        "title": spec["title"],
        "kind": "Jurnal",
        "language": "en",
        "authors": spec.get("authors") or meta["authors"] or spec["venue"],
        "venue": spec["venue"],
        "year": spec["year"],
        "doi": doi,
        "license": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/deed.id",
        "sourceUrl": f"https://doi.org/{doi}",
        "pages": pdf_pages(data),
    }


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def main():
    spec = json.loads((HERE / "catalog_input.json").read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    catalog_path = OUT / "catalog.json"
    previous = json.loads(catalog_path.read_text(encoding="utf-8")) if catalog_path.exists() else {"fields": []}
    previous_fields = {field["id"]: field for field in previous["fields"]}
    fields = []
    problems = []
    for field in spec["fields"]:
        if only and field["id"] not in only:
            if field["id"] in previous_fields:
                fields.append(previous_fields[field["id"]])
            continue
        items = []
        for item_spec in field["items"]:
            try:
                item = wiki_item(field["id"], item_spec) if item_spec["type"] == "wiki" else journal_item(field["id"], item_spec)
            except Exception as error:
                problems.append(f"{field['id']}: {item_spec['title']}: {error}")
                print("  FAILED", problems[-1], flush=True)
                kept = next((old for old in previous_fields.get(field["id"], {}).get("items", []) if old["title"] == item_spec["title"]), None)
                if kept and (OUT / "items" / f"{kept['id']}.json").exists():
                    items.append(kept)
                    print("  kept the previous build of", kept["id"], flush=True)
                continue
            pages = item.pop("pages")
            if len(pages) < 2 or sum(len(p["text"]) for p in pages) < 3000:
                problems.append(f"{field['id']}: {item['title']}: too little text ({len(pages)} pages)")
                print("  FAILED", problems[-1], flush=True)
                continue
            item["pageCount"] = len(pages)
            item["characters"] = sum(len(p["text"]) for p in pages)
            (OUT / "items" / f"{item['id']}.json").write_text(json.dumps({"pages": pages}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            items.append(item)
            print(f"  ok {item['id']}: {item['pageCount']} pages, {item['characters']} chars, {item['license']}", flush=True)
        fields.append({"id": field["id"], "name": field["name"], "icon": field["icon"], "items": items})
        print(f"{field['name']}: {len(items)} items", flush=True)
    catalog = {"version": 1, "builtAt": time.strftime("%Y-%m-%d"), "fields": fields}
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=1), encoding="utf-8")
    keep = {item["id"] for field in fields for item in field["items"]}
    for stale in (OUT / "items").glob("*.json"):
        if stale.stem not in keep:
            stale.unlink()
            print("removed", stale.name)
    print("problems:", problems or "none")


if __name__ == "__main__":
    main()
