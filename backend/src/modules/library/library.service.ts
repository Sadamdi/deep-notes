import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LibraryCatalog, LibraryImportResult, LibraryItem } from "@deep-notes/shared";
import { getDb } from "../../db/index.js";
import { logActivity } from "../../lib/activity.js";
import { AppError } from "../../lib/errors.js";
import type { ExtractedPage } from "../sources/extract.js";
import { startIngestion } from "../sources/ingest.js";

/** Same quota as uploads: a notebook holds at most this many sources. */
const MAX_SOURCES_PER_NOTEBOOK = 40;

/**
 * The library ships with the backend: `backend/library` while developing, `dist/library` in the release archive
 * (the build copies it there), or wherever LIBRARY_DIR points.
 */
function libraryDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [process.env.LIBRARY_DIR, path.join(here, "library"), path.resolve("library"), path.resolve(here, "../../../library")];
  const found = candidates.find((dir) => dir && existsSync(path.join(dir, "catalog.json")));
  if (!found) throw new AppError("NOT_FOUND", "The material library is not installed on this server");
  return found;
}

type StoredItem = LibraryItem & { revision?: number; doi?: string };
let catalog: { fields: Array<{ id: string; name: string; icon: string; items: StoredItem[] }> } | undefined;

function loadCatalog() {
  catalog ??= JSON.parse(readFileSync(path.join(libraryDir(), "catalog.json"), "utf8"));
  return catalog!;
}

export function publicCatalog(): LibraryCatalog {
  return {
    fields: loadCatalog().fields.map((field) => ({
      id: field.id,
      name: field.name,
      icon: field.icon,
      items: field.items.map(({ revision: _revision, doi: _doi, ...item }) => item),
    })),
  };
}

export function findField(fieldId: string) {
  const field = loadCatalog().fields.find((candidate) => candidate.id === fieldId);
  if (!field) throw new AppError("NOT_FOUND", "Bidang tidak ada di rak materi");
  return field;
}

export function findItem(itemId: string): StoredItem {
  for (const field of loadCatalog().fields) {
    const item = field.items.find((candidate) => candidate.id === itemId);
    if (item) return item;
  }
  throw new AppError("NOT_FOUND", `Materi tidak ada di rak: ${itemId}`);
}

function itemPages(itemId: string): ExtractedPage[] {
  if (!/^[a-z0-9-]+$/.test(itemId)) throw new AppError("VALIDATION", "Invalid library item");
  const stored = JSON.parse(readFileSync(path.join(libraryDir(), "items", `${itemId}.json`), "utf8")) as { pages: Array<{ page: number; text: string }> };
  return stored.pages.map((page) => ({ page: page.page, text: page.text }));
}

/**
 * Adds library materials to a notebook as ready-to-read sources. A material another workspace already imported is
 * copied from its stored passages (no AI call); the first import is read like an uploaded PDF.
 */
export async function importLibraryItems(notebookId: string, userId: string, itemIds: string[]): Promise<LibraryImportResult> {
  const db = await getDb();
  const items = [...new Set(itemIds)].map(findItem);
  const existing = await db.query<{ library_item: string }>("SELECT library_item FROM sources WHERE notebook_id = $1 AND library_item IS NOT NULL", [notebookId]);
  const have = new Set(existing.map((row) => row.library_item));
  const wanted = items.filter((item) => !have.has(item.id));
  const count = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM sources WHERE notebook_id = $1", [notebookId]);
  if (count[0]!.n + wanted.length > MAX_SOURCES_PER_NOTEBOOK) {
    throw new AppError("CONFLICT", `Workspace ini hanya muat ${MAX_SOURCES_PER_NOTEBOOK} sumber; sisa tempat ${Math.max(0, MAX_SOURCES_PER_NOTEBOOK - count[0]!.n)}`);
  }
  const added: LibraryImportResult["added"] = [];
  for (const item of wanted) {
    const rows = await db.query<{ id: string }>(
      "INSERT INTO sources(notebook_id, uploaded_by, title, kind, origin, library_item) VALUES ($1,$2,$3,'pdf',$4,$5) RETURNING id",
      [notebookId, userId, item.title, item.sourceUrl, item.id],
    );
    const sourceId = rows[0]!.id;
    await logActivity(notebookId, userId, "source_added", sourceId);
    const copy = await db.query<{ id: string; page_count: number | null }>(
      `SELECT s.id, s.page_count FROM sources s
       WHERE s.library_item = $1 AND s.status = 'ready' AND s.id <> $2 AND EXISTS (SELECT 1 FROM source_chunks c WHERE c.source_id = s.id)
       ORDER BY s.created_at LIMIT 1`,
      [item.id, sourceId],
    );
    if (copy[0]) {
      await db.query(
        `INSERT INTO source_chunks(source_id, notebook_id, page, idx, content, embedding)
         SELECT $1, $2, page, idx, content, embedding FROM source_chunks WHERE source_id = $3`,
        [sourceId, notebookId, copy[0].id],
      );
      await db.query("UPDATE sources SET status = 'ready', page_count = $2, error = NULL WHERE id = $1", [sourceId, copy[0].page_count]);
      added.push({ itemId: item.id, sourceId, status: "ready" });
    } else {
      const id = item.id;
      startIngestion(sourceId, notebookId, async () => itemPages(id));
      added.push({ itemId: item.id, sourceId, status: "processing" });
    }
  }
  return { notebookId, added, skipped: items.filter((item) => have.has(item.id)).map((item) => item.id) };
}
