import { defineConfig, devices } from "@playwright/test";

const liveWorld = process.env.E2E_LOCAL_WORLD === "1";
const backend = "http://127.0.0.1:4017";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://127.0.0.1:5174",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1024 } } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [...(liveWorld ? [{
    command: "pnpm --filter @deep-notes/backend exec tsx src/server.ts",
    cwd: "..",
    env: { NODE_ENV: "test", DATABASE_URL: "", PGLITE_DIR: "memory://", PORT: "4017" },
    url: `${backend}/api/v1/health`,
    timeout: 60_000,
  }] : []), {
    command: process.env.E2E_PREBUILT === "1"
      ? "pnpm exec vite preview --host 127.0.0.1 --port 5174"
      : "pnpm exec vite --host 127.0.0.1 --port 5174",
    env: liveWorld ? { VITE_API_TARGET: backend } : {},
    url: "http://127.0.0.1:5174",
    reuseExistingServer: !liveWorld && !process.env.CI,
    timeout: 60_000,
  }],
});
