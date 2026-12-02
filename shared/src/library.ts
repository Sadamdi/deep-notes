import { z } from "zod";

/**
 * The material library ("Rak materi"): openly licensed starter materials grouped by field of study, so a student can
 * start a workspace without uploading anything. Every item names its licence and original source for attribution.
 */
export const libraryItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** opening lines of the article or the abstract of the paper */
  summary: z.string(),
  /** "Ensiklopedia" (Wikipedia) or "Jurnal" (open-access article) */
  kind: z.string(),
  language: z.enum(["id", "en"]),
  authors: z.string(),
  venue: z.string(),
  year: z.number().int(),
  license: z.string(),
  licenseUrl: z.string().url(),
  sourceUrl: z.string().url(),
  pageCount: z.number().int().positive(),
  characters: z.number().int().positive(),
});
export type LibraryItem = z.infer<typeof libraryItemSchema>;

export const libraryFieldSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  items: z.array(libraryItemSchema),
});
export type LibraryField = z.infer<typeof libraryFieldSchema>;

export const libraryCatalogSchema = z.object({ fields: z.array(libraryFieldSchema) });
export type LibraryCatalog = z.infer<typeof libraryCatalogSchema>;

const itemIds = z.array(z.string().min(3).max(120)).min(1).max(10);

/** Add library materials to an existing workspace. */
export const importLibraryItemsSchema = z.object({ itemIds });
export type ImportLibraryItemsInput = z.infer<typeof importLibraryItemsSchema>;

/** Start a new workspace from a whole field, or from chosen materials. */
export const createLibraryWorkspaceSchema = z
  .object({
    fieldId: z.string().min(2).max(60).optional(),
    itemIds: itemIds.optional(),
    title: z.string().trim().min(3).max(120).optional(),
  })
  .refine((value) => Boolean(value.fieldId) !== Boolean(value.itemIds), { message: "Pilih satu bidang atau beberapa materi" });
export type CreateLibraryWorkspaceInput = z.infer<typeof createLibraryWorkspaceSchema>;

export const libraryImportResultSchema = z.object({
  notebookId: z.string().uuid(),
  added: z.array(z.object({ itemId: z.string(), sourceId: z.string().uuid(), status: z.enum(["processing", "ready"]) })),
  /** materials the workspace already had */
  skipped: z.array(z.string()),
});
export type LibraryImportResult = z.infer<typeof libraryImportResultSchema>;
