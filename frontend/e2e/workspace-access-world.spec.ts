import { expect, test, type BrowserContext } from "@playwright/test";
import type { WorldPresence } from "@deep-notes/shared";

test.skip(process.env.E2E_LOCAL_WORLD !== "1", "Requires the isolated local backend");
test.use({
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  trace: "off",
});

async function register(context: BrowserContext, name: string) {
  const email = `${crypto.randomUUID()}@example.com`;
  const response = await context.request.post("/api/v1/auth/register", { data: { name, email, password: "local-test-pass" } });
  expect(response.status()).toBe(201);
  return { id: (await response.json()).data.id as string, email };
}

test("a new account discovers a public workspace and requests edit access", async ({ page, context, browser, baseURL }) => {
  const owner = await browser.newContext({ baseURL });
  try {
    await register(owner, "Test 1");
    await register(context, "Akun baru");
    const title = `Jaringan Komputer - Demo ${crypto.randomUUID().slice(0, 8)}`;
    const created = await owner.request.post("/api/v1/notebooks", { data: { title, visibility: "public" } });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()).data;
    await page.goto("/workspaces");
    await expect(page.getByText(title)).toHaveCount(0);
    await page.goto("/discover");
    await page.getByRole("article").filter({ hasText: title }).getByRole("link", { name: "Buka workspace" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Bagian workspace" })).toHaveCount(0);
    await page.getByRole("button", { name: "Minta akses edit" }).click();
    await expect(page.getByText("Permintaan edit menunggu persetujuan pemilik.")).toBeVisible();

    const ownerPage = await owner.newPage();
    await ownerPage.goto(`/workspaces/${id}/team#access-requests`);
    await ownerPage.getByRole("button", { name: "Tolak", exact: true }).click();
    await page.reload();
    await expect(page.getByText(/Permintaan ditolak/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Materi publik" })).toBeVisible();
  } finally { await owner.close(); }
});

test("two real browser sessions exchange motion and remove closed avatars", async ({ page, context, browser, baseURL }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "Keyboard and WebGL scenario runs on desktop");
  test.setTimeout(150_000);
  const other = await browser.newContext({ baseURL });
  try {
    const playerA = await register(context, "Test 2");
    const playerB = await register(other, "Test 3");
    const created = await context.request.post("/api/v1/notebooks", { data: { title: "Ruang pemain lokal" } });
    const { id } = (await created.json()).data;
    expect((await context.request.post(`/api/v1/notebooks/${id}/members`, { data: { email: playerB.email, role: "viewer" } })).status()).toBe(201);
    const world = `/workspaces/${id}/world`;
    const presence = `/api/v1/notebooks/${id}/world/presence`;
    const secondPage = await other.newPage();
    const observed: { pose?: WorldPresence["players"][number] } = {};
    secondPage.on("response", async (response) => {
      if (new URL(response.url()).pathname !== presence || response.request().method() !== "GET" || !response.ok()) return;
      const payload = await response.json().catch(() => null);
      const data = payload?.data as WorldPresence | undefined;
      if (data) observed.pose = data.players.find((player) => player.userId === playerA.id);
    });
    await Promise.all([page, secondPage].map(async (tab) => {
      await tab.setViewportSize({ width: 520, height: 600 });
      await tab.emulateMedia({ reducedMotion: "reduce" });
      await tab.addInitScript(() => {
        localStorage.setItem("deep-notes:world-tour-done", "1");
        // Separate players can both keep the room open on their own screens.
        Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      });
      await tab.goto(world, { waitUntil: "domcontentloaded" });
      await expect(tab.locator("[data-world] canvas")).toBeVisible({ timeout: 40_000 });
    }));
    const remote = secondPage.locator(`[data-player-id="${playerA.id}"]`);
    await expect(remote).toHaveText(/Test 2/);
    await expect(page.locator(`[data-player-id="${playerB.id}"]`)).toHaveText(/Test 3/);
    await expect.poll(() => observed.pose).toBeDefined();
    const start = observed.pose;
    expect(start).toBeDefined();
    const transform = await remote.evaluate((node) => node.style.transform);
    await page.keyboard.down("w");
    try {
      await expect.poll(() => observed.pose?.moving ? Math.abs(observed.pose.z - start!.z) : 0, { timeout: 20_000 }).toBeGreaterThan(0.25);
      await expect.poll(async () => remote.evaluate((node) => node.style.transform)).not.toBe(transform);
    } finally { await page.keyboard.up("w"); }
    await expect.poll(() => observed.pose?.moving).toBe(false);
    expect(observed.pose!.yaw).not.toBe(start!.yaw);
    await page.getByRole("navigation", { name: "Sudut ruangan" }).getByRole("button", { name: "Arena game" }).click();
    await expect.poll(() => observed.pose?.area, { timeout: 20_000 }).toBe("game");
    await secondPage.screenshot({ path: info.outputPath("live-room.png") });
    await page.reload();
    await expect(page.locator("[data-world] canvas")).toBeVisible({ timeout: 40_000 });
    await expect(remote).toHaveCount(1);
    let dropUpdates = true;
    await page.route(`**${presence}`, async (route) => {
      if (dropUpdates && route.request().method() === "PUT") await route.abort();
      else await route.continue();
    });
    await expect(remote).toHaveCount(0, { timeout: 22_000 });
    dropUpdates = false;
    await expect(remote).toHaveCount(1);
    await page.goto("/workspaces");
    await expect(remote).toHaveCount(0);
  } finally { await other.close(); }
});

test("room shortcuts work without WebGL", async ({ page, context }) => {
  await register(context, "Test fallback");
  const created = await context.request.post("/api/v1/notebooks", { data: { title: "Ruang tanpa WebGL" } });
  const { id } = (await created.json()).data;
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto(`/workspaces/${id}/world`);
  await expect(page.getByText(/Perangkat ini tidak bisa menampilkan 3D/)).toBeVisible();
  await page.getByRole("navigation", { name: "Sudut ruangan" }).getByRole("button", { name: "Rak materi" }).click();
  await expect(page.getByRole("heading", { name: "Ruang tanpa WebGL" })).toBeVisible();
});
