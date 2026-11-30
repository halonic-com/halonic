import { defineConfig, devices } from "@playwright/test";

/**
 * The port the e2e page is served on; the shell uses 4174, Workflows 4175, Plugins 4176 and Quick
 * ask 4177.
 */
const port = 4178;

/**
 * The Feedback feature's end-to-end run (`pnpm e2e`): the Send feedback dialog laid out in a real
 * Chromium, which jsdom can't do, so its crop box is checked against a short window (HAL-21364),
 * and the Screen Recording explainer, checked against its 600 × 380 window (HAL-22349).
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
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `vite build && vite preview --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/send.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
