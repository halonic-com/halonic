import { definePackageTestConfig } from "@halonicjs/tooling-config/vitest";

export default definePackageTestConfig({
  // Every command result and event payload in these tests must be plain data (HAL-21561).
  test: { setupFiles: ["src/plain-data-guard.test-helper.ts"] },
});
