import { createRequire } from "node:module";
import * as factories from "@halonicjs/kernel-base";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { forbiddenImportsOf } from "./entry-imports.spec.ts";
import * as root from "./index.ts";

/** `@halonicjs/kernel-base`'s entry point, which the engine imports. */
const baseEntry = createRequire(import.meta.url).resolve("@halonicjs/kernel-base");

// Only value names are compared: type-only names don't exist at runtime.
verifies("app.connector-factories", () => {
  it("reaches no yaml, no package root and no workspace past trust-url", () => {
    expect(forbiddenImportsOf(baseEntry)).toEqual([]);
  });

  it("connects with the main entry point's own class and function", () => {
    expect(factories.ConnectorFactories).toBe(root.ConnectorFactories);
    expect(factories.connectorConfigOf).toBe(root.connectorConfigOf);
  });
});
