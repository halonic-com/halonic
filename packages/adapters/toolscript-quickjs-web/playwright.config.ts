import { defineConfig, devices } from "@playwright/test";

/**
 * The browser test (`pnpm test:browser`): the Web Worker isolate in a real
 * Chromium under the worker policy. Only CI runs it, in the `toolscript-web`
 * job, which installs the browser; don't run it on the shared runner
 * (HAL-2418). The spec starts and stops its own servers on 127.0.0.1.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "worker-csp.spec.ts",
  outputDir: "test-results/browser",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
