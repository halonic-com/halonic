import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readSandboxParts } from "./sandbox-parts.ts";

const url = "https://github.com/acme/halonic-preview/releases/download/v0.1.3-preview.7";

verifies("studio-click-test.sandbox-setup-step", () => {
  describe("readSandboxParts", () => {
    let folder = "";
    let app = "";
    let parts = "";

    beforeEach(async () => {
      folder = await mkdtemp(join(tmpdir(), "acme-parts-"));
      app = join(folder, "Halonic");
      parts = join(folder, "profile", "parts");
      await mkdir(app);
    });

    afterEach(async () => {
      await rm(folder, { recursive: true, force: true });
    });

    it("reads each pin beside the app, the parts beside it and the copies the profile keeps", async () => {
      const pin = (size: number, name: string) =>
        JSON.stringify({ version: "0.1.3", sha256: "a".repeat(64), size, url: `${url}/${name}` });
      await writeFile(join(app, "halonic-wsl.json"), pin(80, "halonic-wsl.tar.gz"));
      await writeFile(join(app, "halonic-runtime.json"), pin(20, "halonic-runtime.tar.gz"));
      await writeFile(join(app, "halonic-runtime.tar.gz"), "");
      await mkdir(parts, { recursive: true });
      await writeFile(join(parts, `halonic-wsl-${"a".repeat(64)}.tar.gz`), "");

      await expect(readSandboxParts(app, parts)).resolves.toEqual([
        {
          name: "halonic-wsl",
          pin: { size: 80, url: `${url}/halonic-wsl.tar.gz` },
          beside: false,
          kept: true,
        },
        {
          name: "halonic-runtime",
          pin: { size: 20, url: `${url}/halonic-runtime.tar.gz` },
          beside: true,
          kept: false,
        },
      ]);
    });

    it("finds no pin, part or copy where there are none, the parts folder included", async () => {
      const found = await readSandboxParts(app, parts);

      expect(found.map((part) => [part.pin, part.beside, part.kept])).toEqual([
        [undefined, false, false],
        [undefined, false, false],
      ]);
    });

    it("says which pin isn't one rather than counting it as missing", async () => {
      await writeFile(join(app, "halonic-wsl.json"), JSON.stringify({ version: "0.1.3" }));

      await expect(readSandboxParts(app, parts)).rejects.toThrow("has no size and url");
    });
  });
});
