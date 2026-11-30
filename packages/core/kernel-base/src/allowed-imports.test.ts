import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kernelBaseAllowedImports } from "./allowed-imports.ts";

const sourceFolder = new URL(".", import.meta.url);

/** The package's non-test source files, relative to `src/`. */
function sourceFiles(): string[] {
  return readdirSync(sourceFolder, { recursive: true, encoding: "utf8" }).filter(
    (path) => path.endsWith(".ts") && !/\.(test|spec|test-helper)\.ts$/.test(path),
  );
}

/** Every package specifier one source file imports or re-exports. */
function packageImportsOf(path: string): string[] {
  const text = readFileSync(new URL(path, sourceFolder), "utf8");
  const specifiers = [...text.matchAll(/\bfrom\s+"([^"]+)"/g)].map((match) => match[1] ?? "");
  return specifiers.filter((specifier) => !specifier.startsWith("."));
}

describe("kernelBaseAllowedImports", () => {
  it("lists each entry once, frozen, and never a yaml-reaching root", () => {
    expect(new Set(kernelBaseAllowedImports).size).toBe(kernelBaseAllowedImports.length);
    expect(Object.isFrozen(kernelBaseAllowedImports)).toBe(true);
    expect(kernelBaseAllowedImports).not.toContain("@halonicjs/format");
    expect(kernelBaseAllowedImports).not.toContain("@halonicjs/workspace");
  });

  it("is the only list of packages the source imports", () => {
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(1);
    for (const path of files) {
      for (const specifier of packageImportsOf(path)) {
        expect(kernelBaseAllowedImports, `${path} imports ${specifier}`).toContain(specifier);
      }
    }
  });
});
