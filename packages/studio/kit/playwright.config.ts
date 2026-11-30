import { defineConfig, devices } from "@playwright/test";

/**
 * The port the e2e pages are served on; the shell uses 4174, Workflows 4175, Plugins 4176, Quick
 * ask 4177 and Feedback 4178. The states page keeps Vite's own 5173.
 */
const port = 4179;

/** The pages' own Vite config; `vite.config.ts` serves the states page. */
const viteConfig = "vite.e2e.config.ts";

/**
 * The kit's end-to-end tests (`pnpm e2e`): what jsdom can't show, a part's real sizes, measured in
 * a real Chromium and WebKit against the pages in e2e/pages (HAL-21386). Tauri draws with WebKit
 * on macOS and Linux and with WebView2 (Chromium) on Windows.
 *
 * Only CI runs them, in the `e2e` job, which installs the browsers. Don't run them on the shared
 * runner (HAL-2418). The web server below builds the pages and serves the build with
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
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      // WebKit has no forced-colours mode: Windows high contrast reaches Studio through WebView2.
      grepInvert: /in forced colours/,
    },
  ],
  webServer: {
    command: `vite build --config ${viteConfig} && vite preview --config ${viteConfig} --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/phone-tab-bar.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
