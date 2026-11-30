import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { toolScriptWorkerCsp } from "./index.ts";

verifies("toolscript-quickjs-web.worker-csp", () => {
  // e2e/worker-csp.spec.ts checks in Chromium that the policy is in force in the worker.
  it("is the policy that allows only own-origin scripts and WASM compilation", () => {
    expect(toolScriptWorkerCsp).toBe(
      "default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval'",
    );
  });
});
