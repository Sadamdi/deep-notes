import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeApp, createNotebookWithSources, freshApp, signUp } from "./helpers.js";
import { pgliteDb } from "../src/db/index.js";

let local: Awaited<ReturnType<typeof freshApp>>;
beforeAll(async () => { local = await freshApp(); });
afterAll(async () => { await closeApp(local.db); });

describe("workspace public access", () => {
  it("migrates existing public workspaces to read-only", async () => {
    const before = await pgliteDb();
    try {
      for (const file of (await readdir("./migrations")).filter((name) => /^000[1-7]_.*\.sql$/.test(name)).sort()) {
        await before.exec(await readFile(`./migrations/${file}`, "utf8"));
      }
      const [owner] = await before.query<{ id: string }>(
        "INSERT INTO users(email,name,password_hash) VALUES ('fixture@example.com','Fixture','unused') RETURNING id",
      );
      await before.query("INSERT INTO notebooks(title,owner_id,visibility) VALUES ('Existing workspace',$1,'public')", [owner!.id]);
      await before.exec(await readFile("./migrations/0008_workspace_access_world_presence.sql", "utf8"));
      expect(await before.query("SELECT visibility,public_edit FROM notebooks")).toEqual([{ visibility: "public", public_edit: false }]);
    } finally {
      await before.close();
    }
  });

  it("keeps personal lists and group data scoped while allowing public reading and explicit public editing", async () => {
    const owner = await signUp(local.app, "Demo Test 1");
    const member = await signUp(local.app, "Demo Test 2");
    const visitor = await signUp(local.app, "Demo Test 3");
    const id = await createNotebookWithSources(owner.agent);
    const path = `/api/v1/notebooks/${id}`;
    await owner.agent.post(`${path}/members`).send({ email: member.email, role: "viewer" }).expect(201);
    await visitor.agent.get(path).expect(404);
    await owner.agent.patch(path).send({ visibility: "public" }).expect(200);
    await request(local.app).get(path).expect(401);
    expect((await visitor.agent.get(path).expect(200)).body.data).toMatchObject({ role: "viewer", isMember: false, publicEdit: false });
    expect((await visitor.agent.get("/api/v1/notebooks").expect(200)).body.data).toEqual([]);
    const sources = (await visitor.agent.get(`${path}/sources`).expect(200)).body.data;
    expect((await visitor.agent.get(`${path}/sources/${sources[0].id}/text`).expect(200)).body.data.text).toBeTruthy();
    await visitor.agent.post(`${path}/sources/text`).send({ title: "Test", text: "Test material" }).expect(403);
    await visitor.agent.get(`${path}/notes`).expect(404);
    await visitor.agent.get(`${path}/world/presence`).expect(404);
    await owner.agent.patch(path).send({ publicEdit: true }).expect(200);
    expect((await visitor.agent.get(path).expect(200)).body.data).toMatchObject({ role: "editor", isMember: false });
    await visitor.agent.post(`${path}/sources/text`).send({ title: "Added source", text: "A full test of public editing on shared material." }).expect(202);
    await visitor.agent.delete(`${path}/sources/${sources[0].id}`).expect(403);
    await visitor.agent.patch(path).send({ visibility: "private" }).expect(404);
    await owner.agent.patch(path).send({ visibility: "private" }).expect(200);
    await visitor.agent.get(path).expect(404);
    expect((await member.agent.get(path).expect(200)).body.data.role).toBe("viewer");
  });

  it("paginates search results including ties in creation time", async () => {
    const owner = await signUp(local.app);
    await local.db.query(
      `INSERT INTO notebooks(title, owner_id, visibility) SELECT 'Batch ' || i, $1, 'public' FROM generate_series(1, 51) i`, [owner.id],
    );
    const path = "/api/v1/public/notebooks?page=1&q=Batch";
    const first = (await owner.agent.get(path).expect(200)).body.data;
    const second = (await owner.agent.get(`${path}&cursor=${first.nextCursor}`).expect(200)).body.data;
    expect(first.items).toHaveLength(50);
    expect(second.items).toHaveLength(1);
    expect(first.items.some((item: { id: string }) => item.id === second.items[0].id)).toBe(false);
    expect(second.nextCursor).toBeNull();
  });

  it("rejects, enforces cooldown, approves, and closes requests without duplicate notifications", async () => {
    const owner = await signUp(local.app);
    const guest = await signUp(local.app);
    const other = await signUp(local.app);
    const notebook = await owner.agent.post("/api/v1/notebooks").send({ title: "Access requests", visibility: "public" }).expect(201);
    const path = `/api/v1/notebooks/${notebook.body.data.id}`;
    const ask = () => guest.agent.post(`${path}/edit-request`).send({}).expect(200);
    await Promise.all([ask(), ask()]);
    const ownerNotes = () => owner.agent.get("/api/v1/me/notifications").expect(200);
    expect((await ownerNotes()).body.data.items).toHaveLength(1);
    await other.agent.post(`${path}/join-requests/${guest.id}/approve`).expect(404);
    const reject = () => owner.agent.post(`${path}/join-requests/${guest.id}/reject`).expect(200);
    await Promise.all([reject(), reject()]);
    expect((await guest.agent.get("/api/v1/me/notifications").expect(200)).body.data.items).toHaveLength(1);
    expect((await ask()).body.data).toMatchObject({ status: "rejected", canRequest: false });
    await guest.agent.get(path).expect(200);
    await local.db.query("UPDATE join_requests SET decided_at = now() - interval '25 hours' WHERE user_id = $1", [guest.id]);
    expect((await ask()).body.data.status).toBe("pending");
    await owner.agent.post(`${path}/join-requests/${guest.id}/approve`).expect(200);
    expect((await guest.agent.get(path).expect(200)).body.data).toMatchObject({ role: "editor", isMember: true });
    await other.agent.post(`${path}/edit-request`).send({}).expect(200);
    await owner.agent.patch(path).send({ publicEdit: true }).expect(200);
    expect((await owner.agent.post(`${path}/join-requests/${other.id}/approve`).expect(200)).body.data.status).toBe("closed");
    await owner.agent.patch(path).send({ visibility: "private" }).expect(200);
    await guest.agent.get(path).expect(200);
    await other.agent.get(path).expect(404);
  });
});

it("shares real poses with members of one room, validates bounds, expires and removes poses per tab", async () => {
  const owner = await signUp(local.app);
  const member = await signUp(local.app);
  const stranger = await signUp(local.app);
  const notebook = await owner.agent.post("/api/v1/notebooks").send({ title: "Room", visibility: "public", publicEdit: true }).expect(201);
  const path = `/api/v1/notebooks/${notebook.body.data.id}`;
  await owner.agent.post(`${path}/members`).send({ email: member.email, role: "viewer" }).expect(201);
  const presence = `${path}/world/presence`;
  const pose = { x: 1, z: -2, yaw: 0.5, moving: true, area: "game" };
  const tabId = randomUUID();
  const otherTab = randomUUID();
  await stranger.agent.get(presence).expect(404);
  await member.agent.put(presence).send({ tabId, pose: { ...pose, x: 99 } }).expect(400);
  await member.agent.put(presence).send({ tabId, pose }).expect(200);
  expect((await owner.agent.get(presence).expect(200)).body.data.players).toMatchObject([{ ...pose, userId: member.id }]);
  const second = (await owner.agent.post("/api/v1/notebooks").send({ title: "Other room" }).expect(201)).body.data.id;
  expect((await owner.agent.get(`/api/v1/notebooks/${second}/world/presence`).expect(200)).body.data.players).toEqual([]);
  await member.agent.put(presence).send({ tabId: otherTab, pose: { ...pose, moving: false } }).expect(200);
  await member.agent.delete(`${presence}?tabId=${tabId}`).expect(200);
  expect((await owner.agent.get(presence).expect(200)).body.data.players).toMatchObject([{ moving: false }]);
  await local.db.query("UPDATE world_presence SET last_seen_at = now() - interval '16 seconds' WHERE user_id = $1", [member.id]);
  expect((await owner.agent.get(presence).expect(200)).body.data.players).toEqual([]);
  await member.agent.put(presence).send({ tabId: otherTab, pose }).expect(200);
  await member.agent.delete(`${presence}?tabId=${otherTab}`).expect(200);
  expect((await owner.agent.get(presence).expect(200)).body.data.players).toEqual([]);
});
