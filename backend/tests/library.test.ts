import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../src/db/index.js";
import { waitForIngestion } from "../src/modules/sources/ingest.js";
import { closeApp, freshApp, signUp } from "./helpers.js";

let app: Awaited<ReturnType<typeof freshApp>>["app"];
let db: Db;
beforeAll(async () => {
  ({ app, db } = await freshApp());
}, 60_000);
afterAll(() => closeApp(db));

type Source = { id: string; title: string; status: string; pageCount: number | null; chunkCount: number; origin: string | null };

describe("material library (Rak materi)", () => {
  it("lists openly licensed materials, three per field, with attribution", async () => {
    expect((await request(app).get("/api/v1/library")).status).toBe(401);
    const { agent } = await signUp(app, "Pembaca");
    const res = await agent.get("/api/v1/library");
    expect(res.status).toBe(200);
    const fields = res.body.data.fields as Array<{ id: string; items: Array<{ license: string; sourceUrl: string; pageCount: number }> }>;
    expect(fields.length).toBeGreaterThanOrEqual(20);
    for (const field of fields) {
      expect(field.items.length, field.id).toBe(3);
      for (const item of field.items) {
        expect(item.license).toMatch(/^CC BY(-SA)? 4\.0$/);
        expect(item.sourceUrl).toMatch(/^https:\/\//);
        expect(item.pageCount).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("starts a workspace from a field, then copies the stored passages for the next workspace", async () => {
    const first = await signUp(app, "Pertama");
    const created = await first.agent.post("/api/v1/library/workspaces").send({ fieldId: "kedokteran" });
    expect(created.status).toBe(201);
    expect(created.body.data.added).toHaveLength(3);
    expect(created.body.data.added.every((a: { status: string }) => a.status === "processing")).toBe(true);
    const notebookId = created.body.data.notebookId as string;
    const notebook = (await first.agent.get(`/api/v1/notebooks/${notebookId}`)).body.data;
    expect(notebook).toMatchObject({ role: "owner", visibility: "private", category: "Kedokteran" });
    await waitForIngestion();
    const sources = (await first.agent.get(`/api/v1/notebooks/${notebookId}/sources`)).body.data as Source[];
    expect(sources).toHaveLength(3);
    for (const source of sources) {
      expect(source.status, source.title).toBe("ready");
      expect(source.pageCount).toBeGreaterThan(1);
      expect(source.chunkCount).toBeGreaterThan(0);
      expect(source.origin).toMatch(/^https:\/\/(id\.wikipedia\.org|doi\.org)\//);
    }

    // a second student gets the same materials at once, copied rather than read again
    const second = await signUp(app, "Kedua");
    const again = await second.agent.post("/api/v1/library/workspaces").send({ fieldId: "kedokteran", title: "Blok kardiovaskular" });
    expect(again.status).toBe(201);
    expect(again.body.data.added.every((a: { status: string }) => a.status === "ready")).toBe(true);
    const copied = (await second.agent.get(`/api/v1/notebooks/${again.body.data.notebookId}/sources`)).body.data as Source[];
    expect(copied.map((s) => [s.title, s.chunkCount]).sort()).toEqual(sources.map((s) => [s.title, s.chunkCount]).sort());
    expect((await second.agent.get(`/api/v1/notebooks/${again.body.data.notebookId}`)).body.data.title).toBe("Blok kardiovaskular");

    // the copied passages answer questions in the new workspace
    const ask = await second.agent.post(`/api/v1/notebooks/${again.body.data.notebookId}/ask`).send({ question: "Apa itu tekanan darah tinggi atau hipertensi?" });
    expect(ask.status).toBe(200);
    expect(ask.body.data.citations.length).toBeGreaterThan(0);
  }, 120_000);

  it("adds single materials to an existing workspace, skips ones it already has, and respects roles", async () => {
    const owner = await signUp(app, "Pemilik");
    const viewer = await signUp(app, "Penonton");
    const nb = (await owner.agent.post("/api/v1/notebooks").send({ title: "Belajar campuran" })).body.data.id as string;
    await owner.agent.post(`/api/v1/notebooks/${nb}/members`).send({ email: viewer.email, role: "viewer" });
    const catalog = (await owner.agent.get("/api/v1/library")).body.data.fields as Array<{ id: string; items: Array<{ id: string }> }>;
    const python = catalog.find((f) => f.id === "pemrograman")!.items[0]!.id;
    const law = catalog.find((f) => f.id === "hukum")!.items[1]!.id;

    expect((await viewer.agent.post(`/api/v1/notebooks/${nb}/library`).send({ itemIds: [python] })).status).toBe(403);
    expect((await owner.agent.post(`/api/v1/notebooks/${nb}/library`).send({ itemIds: ["tidak-ada"] })).status).toBe(404);
    const added = await owner.agent.post(`/api/v1/notebooks/${nb}/library`).send({ itemIds: [python, law] });
    expect(added.status).toBe(201);
    expect(added.body.data.added).toHaveLength(2);
    const twice = await owner.agent.post(`/api/v1/notebooks/${nb}/library`).send({ itemIds: [python] });
    expect(twice.body.data).toMatchObject({ added: [], skipped: [python] });
    await waitForIngestion();
    const sources = (await owner.agent.get(`/api/v1/notebooks/${nb}/sources`)).body.data as Source[];
    expect(sources.map((s) => s.status)).toEqual(["ready", "ready"]);
  }, 120_000);

  it("refuses a request that names both a field and materials", async () => {
    const { agent } = await signUp(app, "Ragu");
    expect((await agent.post("/api/v1/library/workspaces").send({ fieldId: "hukum", itemIds: ["x-y-z"] })).status).toBe(400);
    expect((await agent.post("/api/v1/library/workspaces").send({})).status).toBe(400);
    expect((await agent.post("/api/v1/library/workspaces").send({ fieldId: "astrologi" })).status).toBe(404);
  });
});
