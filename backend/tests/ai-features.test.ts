import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Db } from "../src/db/index.js";
import { validateCitations, NOT_FOUND_TEXT, type Retrieved } from "../src/modules/answers/answers.service.js";
import { chunkPages } from "../src/modules/sources/extract.js";
import { assertPublicUrl, htmlToText, isPrivateAddress } from "../src/modules/sources/extract.js";
import { fakeAi, closeApp, createNotebookWithSources, freshApp, OSI_TEXT, signUp, STAR_TEXT, SUBNET_TEXT } from "./helpers.js";

let app: Awaited<ReturnType<typeof freshApp>>["app"];
let db: Db;
beforeAll(async () => {
  ({ app, db } = await freshApp());
}, 60_000);
afterAll(() => closeApp(db));

describe("F-04 cited answers", () => {
  it("answers from the sources with a valid citation", async () => {
    const u = await signUp(app, "Asker");
    const id = await createNotebookWithSources(u.agent);
    const r = await u.agent.post(`/api/v1/notebooks/${id}/ask`).send({ question: "Apa keunggulan topologi bintang ketika satu kabel rusak?" });
    expect(r.status).toBe(200);
    expect(r.body.data.grounded).toBe(true);
    expect(r.body.data.citations.length).toBeGreaterThan(0);
    expect(r.body.data.citations[0]).toMatchObject({ sourceTitle: "Jaringan 1" });
    expect(r.body.data.citations[0].quote.length).toBeGreaterThan(0);
  });

  it("refuses with the fixed not-found text when the sources do not contain the answer", async () => {
    const u = await signUp(app, "Asker");
    const id = await createNotebookWithSources(u.agent);
    const r = await u.agent.post(`/api/v1/notebooks/${id}/ask`).send({ question: "Siapa pemenang piala dunia sepak bola tahun 2010?" });
    expect(r.body.data.grounded).toBe(false);
    expect(r.body.data.text).toBe(NOT_FOUND_TEXT);
    expect(r.body.data.citations).toEqual([]);
  });

  it("answers from an empty notebook with not-found instead of failing", async () => {
    const u = await signUp(app, "Asker");
    const nb = (await u.agent.post("/api/v1/notebooks").send({ title: "Kosong" })).body.data.id;
    const r = await u.agent.post(`/api/v1/notebooks/${nb}/ask`).send({ question: "Apa itu topologi bintang?" });
    expect(r.status).toBe(200);
    expect(r.body.data.grounded).toBe(false);
  });

  it("never retrieves another group's sources", async () => {
    const a = await signUp(app, "GroupA");
    const b = await signUp(app, "GroupB");
    await createNotebookWithSources(a.agent);
    const nbB = (await b.agent.post("/api/v1/notebooks").send({ title: "Punya B" })).body.data.id;
    const r = await b.agent.post(`/api/v1/notebooks/${nbB}/ask`).send({ question: "Apa keunggulan topologi bintang ketika satu kabel rusak?" });
    expect(r.body.data.grounded).toBe(false);
  });

  it("stores questions and lists them with who asked", async () => {
    const u = await signUp(app, "Lister");
    const id = await createNotebookWithSources(u.agent);
    await u.agent.post(`/api/v1/notebooks/${id}/ask`).send({ question: "Apa fungsi lapisan transport pada model OSI?" });
    const list = (await u.agent.get(`/api/v1/notebooks/${id}/questions`)).body.data;
    expect(list).toHaveLength(1);
    expect(list[0].askedByName).toBe("Lister");
  });

  it("validates input", async () => {
    const u = await signUp(app, "Validator");
    const id = await createNotebookWithSources(u.agent);
    expect((await u.agent.post(`/api/v1/notebooks/${id}/ask`).send({ question: "?" })).status).toBe(400);
    expect((await u.agent.post(`/api/v1/notebooks/${id}/ask`).send({})).status).toBe(400);
  });

  it("drops citations that do not point at a retrieved passage and keeps only real quotes", () => {
    const chunks: Retrieved[] = [{ id: "c1", sourceId: "s1", sourceTitle: "Buku", page: 3, content: "TCP bersifat andal dan menjamin pengiriman.", distance: 0.2 }];
    const c = validateCitations([{ n: 1, quote: "tcp bersifat ANDAL" }, { n: 1, quote: "duplikat" }, { n: 9, quote: "hantu" }, { n: 0, quote: "nol" }], chunks);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ sourceId: "s1", page: 3, quote: "tcp bersifat ANDAL" });
    const fabricated = validateCitations([{ n: 1, quote: "kutipan karangan model" }], chunks);
    expect(fabricated[0]!.quote).toBe("TCP bersifat andal dan menjamin pengiriman.");
  });
});

describe("F-10 explanation steps with emotion", () => {
  it("returns steps with an emotion each, plus citations", async () => {
    const u = await signUp(app, "Explainer");
    const id = await createNotebookWithSources(u.agent);
    const r = await u.agent.post(`/api/v1/notebooks/${id}/explain`).send({ question: "Jelaskan topologi bintang dan kerusakan satu kabel" });
    expect(r.body.data.grounded).toBe(true);
    expect(r.body.data.steps.length).toBeGreaterThan(1);
    for (const s of r.body.data.steps) {
      expect(s.text.length).toBeGreaterThan(0);
      expect(["idle", "senang", "sedih", "marah", "antusias", "semangat"]).toContain(s.emotion);
    }
    expect(r.body.data.citations.length).toBeGreaterThan(0);
  });

  it("falls back to a single concerned step when nothing is found", async () => {
    const u = await signUp(app, "Explainer");
    const id = await createNotebookWithSources(u.agent);
    const r = await u.agent.post(`/api/v1/notebooks/${id}/explain`).send({ question: "Jelaskan resep rendang tradisional Minang" });
    expect(r.body.data.grounded).toBe(false);
    expect(r.body.data.steps).toEqual([{ text: NOT_FOUND_TEXT, emotion: "sedih" }]);
  });
});

describe("workspace AI assistance", () => {
  it("returns source-grounded writing help with validated citations", async () => {
    const user = await signUp(app, "Assist");
    const notebookId = await createNotebookWithSources(user.agent);
    const response = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "summarize",
      input: "Apa keunggulan topologi bintang ketika satu kabel rusak?",
    });
    expect(response.status).toBe(200);
    expect(response.body.data.grounded).toBe(true);
    expect(response.body.data.text).toBeTruthy();
    expect(response.body.data.citations.length).toBeGreaterThan(0);
    expect(response.body.data.citations[0].sourceTitle).toBe("Jaringan 1");
  });

  it("suggests questions from the selected source scope", async () => {
    const user = await signUp(app, "Question suggester");
    const notebookId = await createNotebookWithSources(user.agent);
    const response = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "suggest_questions",
      input: "Apa keunggulan topologi bintang ketika satu kabel rusak?",
    });
    expect(response.body.data.grounded).toBe(true);
    expect(response.body.data.items.length).toBeGreaterThan(0);
    expect(response.body.data.citations.length).toBeGreaterThan(0);
  });

  it("suggests questions from selected source passages without a typed context", async () => {
    const user = await signUp(app, "Source suggester");
    const notebookId = await createNotebookWithSources(user.agent);
    const sources = (await user.agent.get(`/api/v1/notebooks/${notebookId}/sources`)).body.data;
    const sourceId = sources.find((source: { title: string }) => source.title === "Jaringan 1").id as string;
    const embed = vi.spyOn(fakeAi, "embed");
    embed.mockClear();
    const generate = vi.spyOn(fakeAi, "generateJson").mockImplementationOnce(async (options) => {
      expect(options.user).toContain(STAR_TEXT);
      expect(options.user).not.toContain(OSI_TEXT);
      expect(options.user).not.toContain(SUBNET_TEXT);
      return options.schema.parse({
        grounded: true,
        text: "Pilih pertanyaan dari materi jaringan.",
        items: [{ question: "Apa fungsi switch pusat?", n: 1 }],
        citations: [],
      });
    });

    const response = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "suggest_questions",
      input: "",
      sourceIds: [sourceId],
    });

    expect(response.status).toBe(200);
    expect(response.body.data.grounded).toBe(true);
    expect(response.body.data.items).toEqual(["Apa fungsi switch pusat?"]);
    expect(response.body.data.citations).toMatchObject([{ sourceTitle: "Jaringan 1" }]);
    expect(embed).not.toHaveBeenCalled();
    generate.mockRestore();
    embed.mockRestore();
  });

  it("returns no suggestions when the ready source scope is empty", async () => {
    const user = await signUp(app, "Empty source suggester");
    const notebookId = (await user.agent.post("/api/v1/notebooks").send({ title: "Workspace kosong" })).body.data.id;
    const response = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "suggest_questions", input: "" });
    expect(response.status).toBe(200);
    expect(response.body.data.grounded).toBe(false);
    expect(response.body.data.items).toEqual([]);
  });

  it("cites suggested questions from the passage each one names", async () => {
    const user = await signUp(app, "Citation asker");
    const notebookId = await createNotebookWithSources(user.agent);
    // the real model leaves "citations" empty for questions and numbers each question instead
    const spy = vi.spyOn(fakeAi, "generateJson").mockImplementationOnce(async (opts) =>
      opts.schema.parse({ grounded: true, text: "Pertanyaan:", items: [{ question: "Apa itu topologi bintang?", n: 1 }, { question: "Tanpa dasar?", n: 99 }], citations: [] }),
    );
    const response = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "suggest_questions", input: "Apa keunggulan topologi bintang ketika satu kabel rusak?" });
    expect(response.body.data.grounded).toBe(true);
    expect(response.body.data.items).toEqual(["Apa itu topologi bintang?"]);
    expect(response.body.data.citations).toHaveLength(1);
    spy.mockRestore();
  });

  it("refuses unsupported requests and rejects invalid or unauthorized input", async () => {
    const user = await signUp(app, "Assist validator");
    const notebookId = await createNotebookWithSources(user.agent);
    const noSession = await request(app).post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "summarize", input: "Ringkas topologi bintang." });
    expect(noSession.status).toBe(401);

    const unsupported = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "summarize",
      input: "Jelaskan resep rendang tradisional Minang.",
    });
    expect(unsupported.status).toBe(200);
    expect(unsupported.body.data.grounded).toBe(false);
    expect(unsupported.body.data.citations).toEqual([]);

    const invalid = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "unknown", input: "?" });
    expect(invalid.status).toBe(400);
    const emptySummary = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "summarize", input: "" });
    expect(emptySummary.status).toBe(400);

    const outsider = await signUp(app, "Assist outsider");
    const forbidden = await outsider.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({ task: "summarize", input: "Ringkas topologi bintang." });
    expect(forbidden.status).toBe(404);

    const otherNotebookId = await createNotebookWithSources(outsider.agent);
    const otherSource = (await outsider.agent.get(`/api/v1/notebooks/${otherNotebookId}/sources`)).body.data[0].id;
    const isolated = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "summarize",
      input: "Ringkas topologi bintang.",
      sourceIds: [otherSource],
    });
    expect(isolated.body.data.grounded).toBe(false);
    expect(isolated.body.data.citations).toEqual([]);

    const isolatedSuggestions = await user.agent.post(`/api/v1/notebooks/${notebookId}/ai/assist`).send({
      task: "suggest_questions",
      input: "",
      sourceIds: [otherSource],
    });
    expect(isolatedSuggestions.body.data.grounded).toBe(false);
    expect(isolatedSuggestions.body.data.citations).toEqual([]);
  });
});

describe("source helpers", () => {
  it("chunks pages on paragraph boundaries and keeps page numbers", () => {
    const long = Array.from({ length: 30 }, (_, i) => `Kalimat nomor ${i} menjelaskan konsep penting dalam jaringan komputer.`).join(" ");
    const chunks = chunkPages([{ page: 1, text: long }, { page: 2, text: "Halaman kedua cukup panjang untuk menjadi satu chunk sendiri." }]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.content.length <= 1400)).toBe(true);
    expect(chunks.some((c) => c.page === 2)).toBe(true);
    expect(chunks.filter((c) => c.page === 1).length).toBeGreaterThan(1);
  });

  it("recognises private network ranges", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it("rejects bad URLs before any request is made", async () => {
    for (const u of ["javascript:alert(1)", "http://user:pass@example.com/", "not a url", "http://127.0.0.1/"]) await expect(assertPublicUrl(u)).rejects.toThrow();
  });

  it("strips scripts and tags from web pages", () => {
    const { title, text } = htmlToText("<html><head><title>Belajar &amp; Maju</title></head><body><script>evil()</script><h1>Halo</h1><p>Isi materi</p></body></html>");
    expect(title).toBe("Belajar & Maju");
    expect(text).toContain("Isi materi");
    expect(text).not.toContain("evil");
  });

  it("reads a web page's own content, not its menus or table of contents", () => {
    const page = `<html><head><title>Perute</title></head><body>
      <header><a>Wikipedia</a> <a>Pancapilar</a></header>
      <nav id="vector-toc"><h2>Daftar isi</h2><ul><li>Fungsi</li><li>Bentuk-bentuk konfigurasi perutean</li></ul></nav>
      <main id="content"><h1>Perute</h1><div class="mw-body-content"><p>Perute meneruskan paket antarjaringan.</p>
      <h2>Fungsi<span class="mw-editsection"><span>[</span><a>sunting</a><span>]</span></span></h2><p>Perute memilih jalur terbaik.</p></div></main>
      <footer>Komunitas Warung Kopi</footer></body></html>`;
    const { title, text } = htmlToText(page);
    expect(title).toBe("Perute");
    expect(text).toContain("Perute meneruskan paket antarjaringan.");
    expect(text).toContain("Perute memilih jalur terbaik.");
    expect(text).not.toMatch(/Daftar isi|Pancapilar|Warung Kopi|sunting/);
  });
});
