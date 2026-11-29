import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page, type Route } from "@playwright/test";

const notebookId = "d1c7d4c7-cb6c-4bd3-a775-1d72c0107c71";
const sessionId = "82d2a741-e44c-4316-aad4-3f55fd876844";
const userId = "a9d101e4-4410-45bb-8256-ff31a18a47fb";
const sourceId = "7a0129a7-d38c-41aa-a1d5-a31241d80c45";
const evidenceDir = fileURLToPath(new URL("../../docs/version/evidence/v20261128-figcraft-reactive-bubi/", import.meta.url));
test.use({ video: "on" });

function envelope(data: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify({ success: true, data }) };
}

function captureDiagnostics(page: Page) {
  const browserErrors: string[] = [];
  const apiResponses: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/v1/")) {
      apiResponses.push(`${response.request().method()} ${url.pathname} → ${response.status()}`);
    }
  });
  return { browserErrors, apiResponses };
}

async function saveEvidence(page: Page, name: string) {
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, `${name}.png`), fullPage: true });
  const video = page.video();
  await page.close();
  if (video) await video.saveAs(join(evidenceDir, `${name}.webm`));
}

async function mockGame(page: Page) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const method = request.method();
    if (pathname === "/api/v1/auth/me") return route.fulfill(envelope({ id: userId, email: "maul@example.com", name: "Maul", course: "Informatika" }));
    if (pathname === `/api/v1/notebooks/${notebookId}`) return route.fulfill(envelope({ id: notebookId, title: "Belajar Jaringan", course: "Informatika", description: null, category: null, visibility: "private", ownerId: userId, role: "owner", createdAt: new Date().toISOString() }));
    if (pathname === `/api/v1/notebooks/${notebookId}/sessions/${sessionId}` && method === "GET") return route.fulfill(envelope({
      id: sessionId,
      hostId: userId,
      mode: "solo",
      status: "running",
      focusTopic: "Topologi",
      roundCount: 1,
      rounds: [{ index: 0, type: "mcq", topic: "Topologi", timeLimitSec: 90, items: [{ type: "mcq", prompt: "Apa perangkat pusat pada topologi bintang?", options: ["Switch pusat", "Kabel koaksial", "Modem dial-up", "Repeater"], topic: "Topologi bintang" }], cue: { intro: "Perhatikan hubungan setiap perangkat.", introAnimation: "wave", introEmotion: "senang" } }],
      answeredRounds: [],
      participants: [{ userId, name: "Maul", score: 0, finished: false, roundsAnswered: 0 }],
      reactions: {},
    }));
    if (pathname === `/api/v1/notebooks/${notebookId}/sessions/${sessionId}/rounds/0/answer` && method === "POST") return route.fulfill(envelope({
      roundIndex: 0,
      results: [{ index: 0, type: "mcq", correct: true, fraction: 1, correctAnswer: 0, explanation: "Switch menjadi pusat koneksi pada topologi bintang.", topic: "Topologi bintang", ref: { sourceId, sourceTitle: "Modul Jaringan", page: 3 } }],
      correctCount: 1,
      total: 1,
      points: 100,
      reaction: { animation: "clap", emotion: "semangat" },
      scoreboard: [],
    }, 201));
    if (pathname === `/api/v1/notebooks/${notebookId}/sources/${sourceId}/pages/3`) return route.fulfill(envelope({ page: 3, text: "Dalam topologi bintang, seluruh perangkat terhubung ke switch pusat." }));
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: `No mock for ${method} ${pathname}` } }) });
  });
}

async function mockCompanion(page: Page) {
  await page.addInitScript(() => {
    type SpeechMockWindow = Window & { __speechUtterance?: SpeechSynthesisUtterance; __speechCancelCount?: number };
    class TestUtterance {
      text: string;
      onstart: SpeechSynthesisUtterance["onstart"] = null;
      onend: SpeechSynthesisUtterance["onend"] = null;
      onerror: SpeechSynthesisUtterance["onerror"] = null;
      constructor(text: string) { this.text = text; }
    }
    const browserWindow = window as SpeechMockWindow;
    browserWindow.__speechCancelCount = 0;
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: TestUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel() { browserWindow.__speechCancelCount = (browserWindow.__speechCancelCount ?? 0) + 1; },
        speak(utterance: SpeechSynthesisUtterance) { browserWindow.__speechUtterance = utterance; },
      },
    });
  });
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const method = request.method();
    if (pathname === "/api/v1/auth/me") return route.fulfill(envelope({ id: userId, email: "maul@example.com", name: "Maul", course: "Informatika" }));
    if (pathname === `/api/v1/notebooks/${notebookId}/sources`) return route.fulfill(envelope([{ id: sourceId, title: "Modul Jaringan", kind: "pdf", status: "ready", error: null, pageCount: 8, origin: null, createdAt: new Date().toISOString(), uploadedBy: userId, uploadedByName: "Maul", chunkCount: 8 }]));
    if (pathname === "/api/v1/companion/catalog") return route.fulfill(envelope({
      mascots: [{ id: "kiko", name: "Bubi", role: "teacher", tagline: "Menjelaskan langkah demi langkah", animations: ["idle", "wave", "think", "point_right", "nod"] }],
      animations: ["idle", "wave", "think", "point_right", "nod"],
      emotions: ["idle", "senang", "sedih", "marah", "antusias", "semangat"],
      styles: ["teacher", "friend", "coach"],
      levels: ["simple", "normal", "detailed"],
      reactions: { waiting_for_ai: { animation: "think", emotion: "idle" } },
      sourceKinds: ["pdf"],
      upload: { maxFileMb: 15, extensions: [".pdf"], plannedExtensions: [] },
    }));
    if (pathname === `/api/v1/notebooks/${notebookId}/companion/explain` && method === "POST") return route.fulfill(envelope({
      questionId: "287d5826-8074-4b69-9a5e-63e63ef113fa",
      question: "Jelaskan topologi bintang",
      performance: {
        id: "5b5f9544-77e3-4675-ae73-73b081b6e0d9",
        mascotId: "kiko",
        style: "teacher",
        level: "normal",
        grounded: true,
        beats: [
          { index: 0, say: "Setiap perangkat terhubung ke satu switch pusat.", emotion: "senang", animation: "wave", citation: 0, durationMs: 1800, voiceNoteId: null },
          { index: 1, say: "Jika satu kabel putus, perangkat lain tetap terhubung.", emotion: "antusias", animation: "think", citation: null, durationMs: 1800, voiceNoteId: null },
        ],
        citations: [{ sourceId, sourceTitle: "Modul Jaringan", page: 3, quote: "Seluruh perangkat dalam topologi bintang terhubung ke switch pusat." }],
        followUps: [],
      },
    }));
    if (pathname === `/api/v1/notebooks/${notebookId}/sources/${sourceId}/pages/3`) return route.fulfill(envelope({ page: 3, text: "Seluruh perangkat dalam topologi bintang terhubung ke switch pusat." }));
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: `No mock for ${method} ${pathname}` } }) });
  });
}

test.describe("Bubi motion evidence · fixture API", () => {
  test("game result follows the server-scored reaction", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const diagnostics = captureDiagnostics(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 390, height: 844 });
    await mockGame(page);
    await page.goto(`/game/${notebookId}/sessions/${sessionId}`);
    await expect(page.getByRole("heading", { name: "Apa perangkat pusat pada topologi bintang?" })).toBeVisible();
    const entrance = page.locator(".bubi-mascot-motion__entrance[data-entering='true']").first();
    await expect(entrance).toHaveCSS("animation-name", "bubi-enter-rise");
    if (testInfo.project.name === "desktop-chromium") {
      await expect(page.getByRole("complementary", { name: "Bubi menemani ronde" })).toBeVisible();
    }
    const suffix = testInfo.project.name === "mobile-chromium" ? "mobile-390" : "desktop-1440";
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({ path: join(evidenceDir, `game-question-${suffix}.png`), animations: "disabled", timeout: 10_000 });
    const answer = page.getByRole("radio", { name: "Switch pusat" });
    await answer.focus();
    await answer.press("Space");
    await expect(answer).toBeChecked();
    await page.getByRole("button", { name: "Kirim jawaban" }).click();
    await expect(page.getByRole("heading", { name: "1 dari 1 benar" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Reaksi Bubi terhadap hasil ronde" })).toContainText("Bubi ikut merayakan hasilmu");
    const reaction = page.getByRole("region", { name: "Reaksi Bubi terhadap hasil ronde" }).locator(".bubi-mascot-motion__pose");
    await expect(reaction).toHaveAttribute("data-motion", "clap");
    expect(diagnostics.browserErrors).toEqual([]);
    expect(diagnostics.apiResponses).toContain(`GET /api/v1/notebooks/${notebookId}/sessions/${sessionId} → 200`);
    expect(diagnostics.apiResponses).toContain(`POST /api/v1/notebooks/${notebookId}/sessions/${sessionId}/rounds/0/answer → 201`);
    await saveEvidence(page, `game-round-reaction-${suffix}`);
  });

  test("read-aloud follows audio events, points to citations, and stops on step change", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const diagnostics = captureDiagnostics(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => window.localStorage.setItem("deep-notes:bubi3d", "on"));
    await mockCompanion(page);
    await page.goto(`/workspaces/${notebookId}/companion`);
    await expect(page.getByRole("heading", { name: "Belajar bareng Bubi" })).toBeVisible();
    await page.getByLabel("Apa yang ingin kamu pahami?").fill("Jelaskan topologi bintang");
    await page.getByRole("button", { name: "Minta penjelasan" }).click();
    await expect(page.getByRole("heading", { name: "Penjelasan dari materi" })).toBeVisible();
    await expect(page.locator("[data-active-citation='true']")).toContainText("Rujukan untuk langkah ini");
    const pose = page.locator(".bubi-mascot-motion__pose").last();
    await expect(pose).toHaveAttribute("data-motion", "point_right");
    await page.getByRole("button", { name: "Bacakan langkah 1 dengan suara perangkat" }).click();
    await page.evaluate(() => {
      const browserWindow = window as Window & { __speechUtterance?: SpeechSynthesisUtterance };
      browserWindow.__speechUtterance?.onstart?.({} as SpeechSynthesisEvent);
    });
    const mascot = page.locator(".bubi-mascot-motion").last();
    await expect(mascot).toHaveAttribute("data-speaking", "true");
    await expect(page.getByRole("status")).toContainText("Bubi sedang membacakan");
    await expect(mascot.locator('[data-renderer="three"] canvas')).toBeVisible();
    const suffix = testInfo.project.name === "mobile-chromium" ? "mobile-390" : "desktop-1440";
    await mkdir(evidenceDir, { recursive: true });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate(() => {
      const browserWindow = window as Window & { __speechUtterance?: SpeechSynthesisUtterance };
      browserWindow.__speechUtterance?.onend?.({} as SpeechSynthesisEvent);
    });
    await expect(page.getByRole("status")).toContainText("Pembacaan selesai");
    await expect(mascot).not.toHaveAttribute("data-speaking", "true");
    await mascot.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(evidenceDir, `companion-speaking-${suffix}.png`), animations: "disabled", timeout: 10_000 });
    if (testInfo.project.name === "mobile-chromium") {
      await page.setViewportSize({ width: 320, height: 800 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await mascot.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidenceDir, "companion-speaking-mobile-320.png"), animations: "disabled", timeout: 10_000 });
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await page.getByRole("button", { name: "Bacakan langkah 1 dengan suara perangkat" }).click();
    await page.evaluate(() => {
      const browserWindow = window as Window & { __speechUtterance?: SpeechSynthesisUtterance };
      browserWindow.__speechUtterance?.onstart?.({} as SpeechSynthesisEvent);
    });
    await expect(mascot).toHaveAttribute("data-speaking", "true");
    await page.getByRole("button", { name: "Langkah 2", exact: true }).click();
    await expect(mascot).not.toHaveAttribute("data-speaking", "true");
    await page.getByRole("button", { name: "Buka halaman 3" }).click();
    await expect(page.getByRole("heading", { name: "Buka materi" })).toBeVisible();
    await expect(page.getByText("Seluruh perangkat dalam topologi bintang terhubung ke switch pusat.", { exact: true })).toBeVisible();
    expect(diagnostics.browserErrors).toEqual([]);
    expect(diagnostics.apiResponses).toContain(`POST /api/v1/notebooks/${notebookId}/companion/explain → 200`);
    expect(diagnostics.apiResponses).toContain(`GET /api/v1/notebooks/${notebookId}/sources/${sourceId}/pages/3 → 200`);
    await page.screenshot({ path: join(evidenceDir, `companion-citation-${suffix}.png`), animations: "disabled", timeout: 10_000 });
    const video = page.video();
    await page.close();
    if (video) await video.saveAs(join(evidenceDir, `companion-study-flow-${suffix}.webm`));
  });
});
