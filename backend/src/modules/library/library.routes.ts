import { createLibraryWorkspaceSchema, importLibraryItemsSchema, type CreateLibraryWorkspaceInput } from "@deep-notes/shared";
import { Router } from "express";
import { getDb } from "../../db/index.js";
import { ok } from "../../lib/apiResponse.js";
import { AppError } from "../../lib/errors.js";
import { asyncHandler } from "../../middleware/asyncHandler.js";
import { requireAuth, sharedMaterialAccess } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { MAX_NOTEBOOKS_PER_USER } from "../notebooks/notebooks.routes.js";
import { findField, findItem, importLibraryItems, publicCatalog } from "./library.service.js";

// a first import of a material is read by the AI, so imports share a modest per-account budget
const importLimit = rateLimit({ windowMs: 10 * 60_000, max: 20, key: (req) => `library:${req.user?.id}` });

export const libraryRoutes = Router();
libraryRoutes.use(requireAuth);

libraryRoutes.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(ok(publicCatalog()));
  }),
);

libraryRoutes.post(
  "/workspaces",
  importLimit,
  validate("body", createLibraryWorkspaceSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as CreateLibraryWorkspaceInput;
    const field = body.fieldId ? findField(body.fieldId) : undefined;
    const itemIds = field ? field.items.map((item) => item.id) : body.itemIds!;
    const first = findItem(itemIds[0]!);
    const db = await getDb();
    const owned = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM notebooks WHERE owner_id = $1", [req.user!.id]);
    if (owned[0]!.n >= MAX_NOTEBOOKS_PER_USER) throw new AppError("CONFLICT", `Kamu sudah memiliki ${MAX_NOTEBOOKS_PER_USER} workspace, batas maksimal`);
    const title = body.title ?? (field ? `${field.name} - Rak materi` : `Rak materi: ${first.title}`.slice(0, 120));
    const rows = await db.query<{ id: string }>(
      "INSERT INTO notebooks(title, course, description, category, visibility, owner_id) VALUES ($1,$2,$3,$4,'private',$5) RETURNING id",
      [
        title,
        field?.name ?? null,
        "Dimulai dari Rak materi Deep Notes. Materinya berlisensi terbuka; sumber aslinya tercantum di setiap materi.",
        field?.name ?? null,
        req.user!.id,
      ],
    );
    const notebookId = rows[0]!.id;
    await db.query("INSERT INTO notebook_members(notebook_id, user_id, role) VALUES ($1,$2,'owner')", [notebookId, req.user!.id]);
    res.status(201).json(ok(await importLibraryItems(notebookId, req.user!.id, itemIds)));
  }),
);

export const libraryNotebookRoutes = Router({ mergeParams: true });
libraryNotebookRoutes.use(requireAuth);

libraryNotebookRoutes.post(
  "/",
  sharedMaterialAccess("editor"),
  importLimit,
  validate("body", importLibraryItemsSchema),
  asyncHandler(async (req, res) => {
    const { itemIds } = req.body as { itemIds: string[] };
    res.status(201).json(ok(await importLibraryItems(req.member!.notebookId, req.user!.id, itemIds)));
  }),
);
