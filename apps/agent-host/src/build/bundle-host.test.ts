import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { anchorImportMeta, bundleHost, computedImports } from "../../esbuild.config.ts";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "agent-host-bundle-"));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function write(path: string, text: string): string {
  const file = join(folder, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

describe("anchorImportMeta", () => {
  it("finds the module's own file from the bundle's URL", () => {
    expect(anchorImportMeta("const here = import.meta.url;", "../../a/src/b.ts")).toBe(
      'const here = new URL("../../a/src/b.ts", import.meta.url).href;',
    );
  });

  it.each(["dirname", "filename"])("refuses import.meta.%s", (property) => {
    expect(() => anchorImportMeta(`const here = import.meta.${property};`, "a.ts")).toThrow(
      `import.meta.${property}`,
    );
  });
});

describe("computedImports", () => {
  it("passes an import of a named module", () => {
    expect(computedImports("await import(\"zod\");\nawait import('node:path', {});")).toEqual([]);
  });

  it.each(["import(name)", "import(`./` + name)", 'import("./" + name)'])("finds %s", (call) => {
    expect(computedImports(`await ${call};`)).toHaveLength(1);
  });
});

describe("bundleHost", () => {
  it("gives each bundled module its own file's URL", async () => {
    const nested = write(
      "packages/a/src/nested.ts",
      "export const here: string = import.meta.url;\n",
    );
    const entry = write(
      "apps/host/src/host.ts",
      'export { here } from "../../../packages/a/src/nested.ts";\n',
    );
    const bundle = await bundleHost(entry, join(folder, "apps/host/dist/host.mjs"));

    const loaded = (await import(pathToFileURL(bundle.path).href)) as { here: string };
    // Compare paths, not URLs: on Windows `pathToFileURL` writes the `~` of a
    // short folder name as `%7E` and `new URL` leaves it, for the same file.
    expect(fileURLToPath(loaded.here)).toBe(nested);
  });

  it("leaves outside packages and Node's modules for Node to load", async () => {
    const entry = write("host.ts", 'export { z } from "zod";\nexport { join } from "node:path";\n');
    const bundle = await bundleHost(entry, join(folder, "host.mjs"));

    expect(bundle.imports).toEqual(["node:path", "zod"]);
  });

  it("refuses a bundle that would import esbuild when it runs", async () => {
    const entry = write("host.ts", 'export { build } from "esbuild";\n');
    await expect(bundleHost(entry, join(folder, "host.mjs"))).rejects.toThrow("esbuild");
  });

  it("refuses a bundle with an import it can't name at build time", async () => {
    const entry = write("host.ts", "export const load = (name: string) => import(name);\n");
    await expect(bundleHost(entry, join(folder, "host.mjs"))).rejects.toThrow("import(name");
  });

  it("bundles the real host into a file that imports neither esbuild nor our packages", async () => {
    const host = join(import.meta.dirname, "..", "host.ts");
    const bundle = await bundleHost(host, join(folder, "apps/agent-host/dist/host.mjs"));

    for (const name of bundle.imports) {
      expect(name).not.toBe("esbuild");
      expect(name.startsWith("@halonicjs/")).toBe(false);
    }
    expect(readFileSync(bundle.path, "utf8")).not.toMatch(/from\s*["']esbuild["']/);
  });
});
