import { defineConfig, devices } from "@playwright/test";

/**
 * Tests run against the BUILT site (dist/) served by "vite preview" - exactly what is
 * published to GitHub Pages, so vanilla pages are tested as shipped (native ESM, no dev server).
 *
 *   pnpm build && pnpm e2e
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4173/",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm preview",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env.CI,
  },
});
