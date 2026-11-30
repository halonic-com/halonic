import { createRequire } from "node:module";
import * as listedTools from "@halonicjs/kernel-base";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { forbiddenImportsOf } from "./entry-imports.spec.ts";
import * as root from "./index.ts";

/** `@halonicjs/kernel-base`'s entry point, which the engine imports. */
const baseEntry = createRequire(import.meta.url).resolve("@halonicjs/kernel-base");

// Only value names are compared: type-only names don't exist at runtime.
verifies("ports.listed-tool-approval", () => {
  it("reaches no yaml, no package root and no workspace past trust-url", () => {
    expect(forbiddenImportsOf(baseEntry)).toEqual([]);
  });

  it("reads a listing and checks a call with the main entry point's own functions", () => {
    expect(listedTools.readToolListing).toBe(root.readToolListing);
    expect(listedTools.checkToolCall).toBe(root.checkToolCall);
  });
});
