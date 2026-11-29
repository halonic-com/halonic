import { describe, expect, it } from "vitest";
import { kernelBaseAllowedImports } from "./allowed-imports.ts";

describe("kernelBaseAllowedImports", () => {
  it("lists each entry once, frozen, and never a yaml-reaching root", () => {
    expect(new Set(kernelBaseAllowedImports).size).toBe(kernelBaseAllowedImports.length);
    expect(Object.isFrozen(kernelBaseAllowedImports)).toBe(true);
    expect(kernelBaseAllowedImports).not.toContain("@halonicjs/format");
    expect(kernelBaseAllowedImports).not.toContain("@halonicjs/workspace");
  });
});
