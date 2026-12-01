import { defineConfig, devices } from "@playwright/test";

/**
 * The port the e2e page is served on; the shell uses 4174, Workflows 4175, Plugins 4176, Quick
 * ask 4177, Feedback 4178 and the kit 4179.
 */
const port = 4180;

/**
 * The Inbox's end-to-end run (`pnpm e2e`): the Inbox laid out in a real Chromium and WebKit,
 * which jsdom can't do, so a long Needs you is checked to scroll in its own list and never make
 * the window scroll (HAL-22735).
 *
 * Only CI runs it, in the `e2e` job, which installs the browsers. Don't run it on the shared
 * runner (HAL-2418). The web server builds the page (vite.config.ts) and serves the build with
 * `vite preview`; Playwright stops it when the tests end.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results/runs",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `vite build && vite preview --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/inbox-window.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
