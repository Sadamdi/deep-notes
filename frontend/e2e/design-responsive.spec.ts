import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page, type Route } from "@playwright/test";

const userId = "a9d101e4-4410-45bb-8256-ff31a18a47fb";
const notebookId = "d1c7d4c7-cb6c-4bd3-a775-1d72c0107c71";
const evidenceDir = fileURLToPath(new URL("../../docs/version/evidence/v20261128-figcraft-reactive-bubi/", import.meta.url));

function envelope(data: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify({ success: true, data }) };
}

async function expectNoHorizontalOverflow(page: Page) {
  const layout = await page.evaluate(() => ({
    fits: document.documentElement.scrollWidth <= window.innerWidth,
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    offenders: [...document.querySelectorAll("body *")]
      .map((element) => ({ name: element.tagName.toLowerCase(), className: typeof element.className === "string" ? element.className : "", text: element.textContent?.trim().slice(0, 36), right: Math.round(element.getBoundingClientRect().right) }))
      .filter((element) => element.right > window.innerWidth + 1)
      .slice(0, 8),
  }));
  expect(layout.fits, `Unexpected horizontal overflow: ${JSON.stringify(layout)}`).toBe(true);
}

test("landing, auth, workspace preview, tabs, and home fit narrow screens", async ({ page }) => {
  test.setTimeout(90_000);
  let authenticated = false;
  let hasNotebook = true;
  let notebookRequestFails = false;
  const user = { id: userId, email: "maul@example.com", name: "Maul", course: "Informatika", lookingForPartners: false };
  const notebook = { id: notebookId, title: "Workspace uji untuk memastikan judul yang sangat panjang tetap rapi di layar ponsel", course: "Informatika", description: "Materi untuk cek tampilan", category: "Informatika", visibility: "private", ownerId: userId, role: "owner", createdAt: "2026-11-28T00:00:00.000Z" };

  await page.route("**/api/v1/**", async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/v1/auth/me") {
      return authenticated
        ? route.fulfill(envelope(user))
        : route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk." } }) });
    }
    if (pathname === "/api/v1/me/notifications") return route.fulfill(envelope({ items: [], unreadCount: 0 }));
    if (pathname === "/api/v1/me/stats") return route.fulfill(envelope({ points: 0, streak: 3, bestStreak: 4, lastPlayDate: "2026-11-28", sessionsPlayed: 1, playedToday: true, badges: [], allBadges: [] }));
    if (pathname === "/api/v1/notebooks") {
      return notebookRequestFails
        ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "UNAVAILABLE", message: "Notebook sementara tidak tersedia." } }) })
        : route.fulfill(envelope(hasNotebook ? [notebook] : []));
    }
    if (pathname === `/api/v1/notebooks/${notebookId}`) return route.fulfill(envelope(notebook));
    if (pathname === `/api/v1/notebooks/${notebookId}/sources`) return route.fulfill(envelope([]));
    if (pathname === "/api/v1/feed") return route.fulfill(envelope({ posts: [], nextBefore: null }));
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: `Responsive fixture: ${route.request().method()} ${pathname}` } }) });
  });

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await page.goto("/");
    await expect(page.locator(".brand-wordmark-image:visible").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pahami materi kuliah bareng Bubi." })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Akun" }).getByRole("link", { name: "Mulai belajar" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Masuk" })).toHaveAttribute("href", "/login");
    await expect(page.locator(".landing-bubi")).toHaveAttribute("src", "/assets/landing-bubi-face.svg");
    await expect(page.locator(".landing-bubi-stage")).toHaveCSS("animation-name", "landing-head-rise");
    await expect(page.locator(".landing-bubble-art").first()).toHaveCSS("animation-name", "landing-bubble-drift");
    await expect(page.getByRole("heading", { name: "Kumpulkan bahan" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/login");
    await expect(page.locator(".brand-wordmark-image:visible").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
    await expect(page.locator(".auth-art-panel")).toBeHidden();
    await expect(page.locator(".auth-mobile-bubble--one")).toHaveCSS("animation-name", "auth-bubble-drift");
    await expectNoHorizontalOverflow(page);

    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Sign Up" })).toBeVisible();
    await expect(page.getByLabel("Nama Lengkap")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto("/recover");
    await expect(page.getByRole("heading", { name: "Pulihkan akses akun" })).toBeVisible();
    await expect(page.getByLabel("Email kampus")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }

  authenticated = false;
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".landing-bubi")).toBeVisible();
  await expect(page.locator(".landing-bubi")).toHaveAttribute("src", "/assets/landing-bubi-face.svg");
  await expect(page.locator(".landing-bubi-stage")).toHaveCSS("animation-name", "landing-head-rise");
  const heroColors = await page.evaluate(() => ({
    headline: getComputedStyle(document.querySelector(".landing-hero h1")!).color,
    overlay: getComputedStyle(document.querySelector(".landing-hero")!, "::before").backgroundImage,
    cards: [...document.querySelectorAll(".landing-hero + section article")].map((card) => ({ color: getComputedStyle(card).color, background: getComputedStyle(card).backgroundColor })),
  }));
  expect(heroColors.headline).toBe("rgb(255, 255, 255)");
  expect(heroColors.overlay).toContain("linear-gradient");
  expect(heroColors.cards).toHaveLength(3);
  await expect.poll(() => page.locator(".landing-bubi").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  for (const path of ["/login", "/register"]) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(path);
    const face = page.locator(".auth-art-wave");
    const head = page.locator(".auth-art-head-rise");
    const bubble = page.locator(".auth-art-orb-large");
    const leftArm = page.locator(".auth-art-arm--left");
    const rightArm = page.locator(".auth-art-arm--right");
    await expect(face).toBeVisible();
    await expect(page.locator(".bubi-mascot-art")).toHaveCount(0);
    await expect(face).toHaveCSS("animation-name", "none");
    await expect(head).toHaveCSS("animation-name", "auth-head-rise");
    await expect(bubble).toHaveCSS("animation-name", "auth-bubble-drift");
    const headMotion = await head.evaluate((element) => {
      const animation = element.getAnimations()[0];
      animation.pause();
      animation.currentTime = 320;
      const rising = getComputedStyle(element).translate !== "none" && getComputedStyle(element).translate !== "0px 0px";
      animation.currentTime = 1400;
      const settled = animation.effect?.getComputedTiming().progress === 1;
      return { rising, settled };
    });
    expect(headMotion).toEqual({ rising: true, settled: true });
    await expect(leftArm.locator("img")).toHaveCSS("transform", "matrix(-1, 0, 0, 1, 0, 0)");
    expect((await leftArm.boundingBox())!.y).toBeLessThan((await rightArm.boundingBox())!.y);
    for (const arm of [leftArm, rightArm]) {
      await expect.poll(() => arm.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(200);
      await expect(arm).toHaveCSS("animation-name", "auth-arm-greet");
      const transforms = await arm.evaluate((element) => {
        const animation = element.getAnimations()[0];
        animation.pause();
        animation.currentTime = 250;
        const waving = new DOMMatrix(getComputedStyle(element).transform).isIdentity;
        animation.currentTime = 1100;
        return { waving, resting: new DOMMatrix(getComputedStyle(element).transform).isIdentity };
      });
      expect(transforms).toEqual({ waving: false, resting: true });
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(head).toHaveCSS("animation-name", "none");
    await expect(bubble).toHaveCSS("animation-name", "none");
    await expect(leftArm).toHaveCSS("animation-name", "none");
    await expect(rightArm).toHaveCSS("animation-name", "none");
    await expectNoHorizontalOverflow(page);
  }

  authenticated = true;
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/workspaces/new");
    await expect(page.getByRole("heading", { name: "Buat workspace baru" })).toBeVisible();
    const longWorkspaceTitle = "Jaringan Komputer UTS dengan materi persiapan ujian semester ini";
    await page.getByLabel("Judul workspace").fill(longWorkspaceTitle);
    await page.getByLabel("Mata kuliah").fill("Jaringan Komputer");
    await page.getByLabel("Kategori").selectOption("Matematika");
    await page.getByLabel("Deskripsi").fill("Catatan dan slide untuk ujian tengah semester.");
    await page.locator('input[type="radio"][value="public"]').check();
    const preview = page.getByRole("complementary", { name: "Pratinjau workspace" });
    await expect(preview).toContainText(longWorkspaceTitle);
    await expect(preview).toContainText("Jaringan Komputer");
    await expect(preview).toContainText("Matematika · Publik");
    await expect(preview).toContainText("Catatan dan slide");
    const previewAfterForm = await page.evaluate(() => {
      const form = document.querySelector("form");
      const aside = document.querySelector('aside[aria-label="Pratinjau workspace"]');
      return Boolean(form && aside && aside.getBoundingClientRect().top >= form.getBoundingClientRect().bottom);
    });
    expect(previewAfterForm).toBe(true);
    await expectNoHorizontalOverflow(page);

    await page.goto(`/workspaces/${notebookId}`);
    const tabs = page.getByRole("navigation", { name: "Bagian workspace" });
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole("link", { name: "Belajar dengan Bubi" })).toBeVisible();
    const tabHeights = await tabs.locator("a, span").evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
    expect(tabHeights.every((height) => height <= 44)).toBe(true);
    await expectNoHorizontalOverflow(page);

    await page.goto("/home");
    const mobileTopbar = page.locator(".app-content-surface > header.sticky");
    await expect(mobileTopbar.locator(".app-wordmark-link")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navigasi bawah" })).toBeVisible();
    const mobileTopbarLayout = await mobileTopbar.evaluate((element) => {
      const brand = element.querySelector(".app-wordmark-link")!.getBoundingClientRect();
      const notification = element.querySelector("button[aria-label^='Buka notifikasi']")!.getBoundingClientRect();
      return {
        brandCenter: brand.top + brand.height / 2,
        notificationCenter: notification.top + notification.height / 2,
        borderBottomWidth: getComputedStyle(element).borderBottomWidth,
      };
    });
    expect(Math.abs(mobileTopbarLayout.brandCenter - mobileTopbarLayout.notificationCenter)).toBeLessThan(2);
    expect(mobileTopbarLayout.borderBottomWidth).toBe("0px");
    await page.getByRole("button", { name: "Buka menu" }).click();
    const mobileMenu = page.getByRole("navigation", { name: "Navigasi seluler" });
    await expect(mobileMenu.getByRole("link", { name: "Teman belajar" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(mobileMenu).toBeHidden();
    await expect(page.getByText("Lanjutkan Belajar", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Streak belajar 3 hari" })).toBeVisible();
    await expect(page.locator(".streak-card__mascot img")).toHaveAttribute("src", "/assets/streak-1-bubi.svg");
    await expect(page.locator(".streak-card__number")).toHaveText("3");
    await expect(page.getByRole("heading", { name: "Workspace saya" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Lanjutkan dengan Bubi" })).toHaveAttribute("href", `/workspaces/${notebookId}/companion`);
    await expectNoHorizontalOverflow(page);
    if (width === 390) {
      await mkdir(evidenceDir, { recursive: true });
      await page.screenshot({ path: join(evidenceDir, "home-mobile-390.png"), animations: "disabled", timeout: 10_000 });
    }
  }

  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto("/home");
  const homeBrand = page.locator(".app-desktop-topbar .app-wordmark-link");
  const resumeCard = page.locator(".home-resume-card");
  await expect(homeBrand).toBeVisible();
  await expect(resumeCard).toBeVisible();
  await expect.poll(() => homeBrand.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(1000);
  const topbarAlignment = await page.evaluate(() => {
    const brand = document.querySelector(".app-desktop-topbar .app-wordmark-link")!.getBoundingClientRect();
    const notification = document.querySelector(".app-desktop-topbar button[aria-label^='Buka notifikasi']")!.getBoundingClientRect();
    const topbar = document.querySelector(".app-desktop-topbar")!;
    return {
      brandCenter: brand.top + brand.height / 2,
      notificationCenter: notification.top + notification.height / 2,
      borderBottomWidth: getComputedStyle(topbar).borderBottomWidth,
    };
  });
  expect(Math.abs(topbarAlignment.brandCenter - topbarAlignment.notificationCenter)).toBeLessThan(2);
  expect(topbarAlignment.borderBottomWidth).toBe("0px");
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, "home-desktop-1440.png"), animations: "disabled", timeout: 10_000 });
  await page.goto("/workspaces");
  await expect(page.getByRole("heading", { name: "Semua workspace" })).toBeVisible();
  await expect(page.locator(".workspace-list-card")).toHaveCount(1);
  await expect(page.locator(".workspace-cover__label")).toContainText("Informatika");
  await expect(page.locator(".workspace-list-card")).toContainText("owner");
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: join(evidenceDir, "workspaces-desktop-1440.png"), animations: "disabled", timeout: 10_000 });

  await page.goto(`/workspaces/${notebookId}`);
  await expect(page.locator(".workspace-learning-panel")).toHaveCount(3);
  const desktopColumns = await page.locator(".workspace-learning-panels").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
  expect(desktopColumns).toBe(3);
  await page.screenshot({ path: join(evidenceDir, "workspace-detail-desktop-1440.png"), animations: "disabled", timeout: 10_000 });

  hasNotebook = false;
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "Buat workspace" })).toHaveAttribute("href", "/workspaces/new");
  notebookRequestFails = true;
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto("/home");
  await expect(page.locator(".desktop-icon-rail")).toHaveCSS("width", "96px");
  await expect(page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Teman belajar" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Teman belajar" })).toHaveAttribute("title", "Teman belajar");
  const routeColors = [
    { path: "/home", key: "home", color: "rgb(37, 183, 167)" },
    { path: "/discover", key: "discover", color: "rgb(188, 235, 220)" },
    { path: "/workspaces", key: "workspace", color: "rgb(167, 150, 242)" },
    { path: "/game", key: "game", color: "rgb(255, 209, 102)" },
    { path: "/studio", key: "studio", color: "rgb(255, 116, 104)" },
    { path: "/profile", key: "profile", color: "rgb(188, 235, 220)" },
  ];
  for (const route of routeColors) {
    await page.goto(route.path);
    const activeLink = page.locator(`.desktop-icon-rail [data-nav-key="${route.key}"]`);
    await expect(activeLink).toHaveClass(/icon-rail-link-active/);
    await expect(activeLink.locator("img")).toHaveAttribute("src", `/assets/navbar/${route.key}-active.svg`);
    await expect.poll(() => activeLink.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(route.color);
  }
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "Teman belajar" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workspace belum termuat" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Workspace belum termuat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Coba lagi" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Buat workspace" })).toHaveCount(0);
});

test("home composer sends one post and Discover filters server results", async ({ page }) => {
  const user = { id: userId, email: "maul@example.com", name: "Maul", course: "Informatika", lookingForPartners: false };
  const postInput: { body?: string } = {};
  const publicNotebooks = [
    { id: "b6af03ec-040e-4778-9214-69c6dd2edddb", title: "Kalkulus 1", course: "Matematika", description: "Kumpulan materi limit dan turunan.", category: "Matematika", visibility: "public", ownerId: userId, createdAt: "2026-11-28T00:00:00.000Z", memberCount: 9, sourceCount: 5, isMember: true },
    { id: notebookId, title: "Jaringan Komputer", course: "Informatika", description: "Belajar OSI, topologi, dan subnetting.", category: "Informatika", visibility: "public", ownerId: userId, createdAt: "2026-11-28T00:00:00.000Z", memberCount: 4, sourceCount: 12, isMember: false },
    ...Array.from({ length: 10 }, (_, index) => ({ id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, title: `Topik Uji ${index + 1}`, course: "Informatika", description: "Workspace untuk menguji kartu di bawah fold.", category: "Informatika", visibility: "public", ownerId: userId, createdAt: "2026-11-28T00:00:00.000Z", memberCount: 2, sourceCount: 3, isMember: false })),
  ];

  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === "/api/v1/auth/me") return route.fulfill(envelope(user));
    if (pathname === "/api/v1/me/notifications") return route.fulfill(envelope({ items: [], unreadCount: 0 }));
    if (pathname === "/api/v1/me/stats") return route.fulfill(envelope({ points: 0, streak: 2, bestStreak: 2, lastPlayDate: "2026-11-28", sessionsPlayed: 1, playedToday: true, badges: [], allBadges: [] }));
    if (pathname === "/api/v1/notebooks") return route.fulfill(envelope([{ id: notebookId, title: "Jaringan Komputer", course: "Informatika", description: "Belajar bersama", category: "Informatika", visibility: "private", ownerId: userId, role: "owner", createdAt: "2026-11-28T00:00:00.000Z" }]));
    if (pathname === "/api/v1/notebooks/d1c7d4c7-cb6c-4bd3-a775-1d72c0107c71/sessions") return route.fulfill(envelope([]));
    if (pathname === "/api/v1/feed" && request.method() === "GET") return route.fulfill(envelope({ posts: [], nextBefore: null }));
    if (pathname === "/api/v1/posts" && request.method() === "POST") {
      postInput.body = request.postDataJSON().body;
      return route.fulfill(envelope({ id: "f7b0ad4f-0309-43f8-bd34-62c3e78e9087" }));
    }
    if (pathname === "/api/v1/public/notebooks") return route.fulfill(envelope(publicNotebooks));
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: `Feed/discover fixture: ${request.method()} ${pathname}` } }) });
  });

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: "Jelajah Workspace" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Buat workspace" })).toHaveAttribute("href", "/workspaces/new");
    await expect(page.getByRole("heading", { name: "Jaringan Komputer" })).toBeVisible();
    await page.keyboard.press("/");
    await expect(page.getByRole("textbox", { name: "Cari workspace" })).toBeFocused();
    await page.getByRole("combobox", { name: "Urutkan workspace" }).selectOption("title");
    const sortedTitles = await page.locator(".discover-workspace-card h2").allTextContents();
    expect(sortedTitles.slice(0, 2)).toEqual(["Jaringan Komputer", "Kalkulus 1"]);
    const lastCard = page.locator(".discover-workspace-card").last();
    await expect(lastCard).toHaveAttribute("data-scroll-reveal", "waiting");
    await lastCard.scrollIntoViewIfNeeded();
    await expect(lastCard).toHaveAttribute("data-scroll-reveal", "visible");
    await page.locator(".discover-workspace-card").first().scrollIntoViewIfNeeded();
    await expect(page.locator(".discover-workspace-card").first()).toHaveAttribute("data-scroll-reveal", "visible");
    await page.getByRole("group", { name: "Filter topik" }).getByRole("button", { name: "Matematika" }).click();
    await expect(page.getByRole("heading", { name: "Kalkulus 1" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Jaringan Komputer" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  }

  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto("/home");
  await page.getByRole("button", { name: "Tulis unggahan" }).click();
  await page.getByLabel("Bagikan hal yang kamu pelajari").fill("Hari ini saya memahami lapisan OSI.");
  await page.getByRole("button", { name: "Bagikan unggahan" }).click();
  await expect.poll(() => postInput.body).toBe("Hari ini saya memahami lapisan OSI.");
  await expect(page.getByRole("button", { name: "Tutup formulir", exact: true })).toHaveAttribute("aria-expanded", "true");
  await expectNoHorizontalOverflow(page);
});

test("login, registration, and password recovery submit the expected server requests", async ({ page }) => {
  const user = { id: userId, email: "maul@example.com", name: "Maul", course: "Informatika", lookingForPartners: false };
  const submitted: Record<string, unknown> = {};

  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    if (pathname === "/api/v1/auth/me") return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk." } }) });
    if (["/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/password-reset/request", "/api/v1/auth/password-reset/confirm"].includes(pathname) && method === "POST") {
      submitted[pathname] = request.postDataJSON();
      if (pathname === "/api/v1/auth/password-reset/request") return route.fulfill(envelope({ requested: true, message: "If the address is registered, a password reset link will be sent." }, 202));
      if (pathname === "/api/v1/auth/password-reset/confirm") return route.fulfill(envelope({ changed: true }));
      return route.fulfill(envelope(user));
    }
    if (pathname === "/api/v1/me/notifications") return route.fulfill(envelope({ items: [], unreadCount: 0 }));
    if (pathname === "/api/v1/me/stats") return route.fulfill(envelope({ points: 0, streak: 0, bestStreak: 0, lastPlayDate: null, sessionsPlayed: 0, playedToday: false, badges: [], allBadges: [] }));
    if (pathname === "/api/v1/notebooks") return route.fulfill(envelope([]));
    if (pathname === "/api/v1/feed") return route.fulfill(envelope({ posts: [], nextBefore: null }));
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: `Auth fixture: ${method} ${pathname}` } }) });
  });

  await page.goto("/login");
  await page.getByLabel("Email kampus").fill(user.email);
  await page.locator("#login-password").fill("password-uji-123");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(submitted["/api/v1/auth/login"]).toEqual({ email: user.email, password: "password-uji-123" });

  await page.goto("/register");
  await page.getByLabel("Nama Lengkap").fill(user.name);
  await page.getByLabel("Email kampus").fill("baru@example.com");
  await page.locator("#register-password").fill("password-uji-456");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(submitted["/api/v1/auth/register"]).toEqual({ name: user.name, email: "baru@example.com", password: "password-uji-456" });

  await page.goto("/recover");
  await page.getByLabel("Email kampus").fill(user.email);
  await page.getByRole("button", { name: "Kirim tautan pemulihan" }).click();
  await expect(page.getByRole("status")).toContainText("If the address is registered");
  expect(submitted["/api/v1/auth/password-reset/request"]).toEqual({ email: user.email });

  await page.goto("/recover?token=token-uji");
  await page.locator("#recovery-password").fill("password-baru-123");
  await page.locator("#recovery-confirm").fill("password-baru-123");
  await page.getByRole("button", { name: "Simpan kata sandi baru" }).click();
  await expect(page.getByRole("status")).toContainText("Kata sandi berhasil diubah");
  expect(submitted["/api/v1/auth/password-reset/confirm"]).toEqual({ token: "token-uji", newPassword: "password-baru-123" });
});

test("unknown routes show a branded recovery page and respect reduced motion", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk." } }) }));
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/route-yang-tidak-ada");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Kembali" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ke beranda" })).toHaveAttribute("href", "/");
    await expect(page.locator('[data-bubi-artwork="senang"]')).toBeVisible();
    await expect(page.locator('[data-motion="wave"] .bubi-part--arm-right')).toHaveCSS("animation-name", "bubi-wave");
    await expectNoHorizontalOverflow(page);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator('[data-motion="wave"] .bubi-part--arm-right')).toHaveCSS("animation-name", "none");
  await page.getByRole("link", { name: "Ke beranda" }).click();
  await expect(page).toHaveURL(/\/$/);
});
