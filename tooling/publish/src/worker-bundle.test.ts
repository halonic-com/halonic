import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { buildWorkerBundle, hashScript, MAX_COMPRESSED_BYTES } from "./worker-bundle.ts";

const entryPoint = fileURLToPath(
  new URL("../../../packages/targets/cloudflare/runtime/src/index.ts", import.meta.url),
);

// Every test here bundles the real Worker, and some bundle it twice. That takes about 2.5 s on a quiet
// runner and more on a busy one, so the 5 s default is too tight (HAL-10678).
const BUNDLE_TEST_TIMEOUT_MS = 30_000;

verifies("publish.worker-bundle", () => {
  describe("buildWorkerBundle", { timeout: BUNDLE_TEST_TIMEOUT_MS }, () => {
    it("gives the same bytes and the same hash on every build", async () => {
      const first = await buildWorkerBundle(entryPoint);
      const second = await buildWorkerBundle(entryPoint);
      expect(second.script).toBe(first.script);
      expect(second.hash).toBe(first.hash);
    });

    it("gives the same bytes from another working folder", async () => {
      const before = process.cwd();
      const folder = await mkdtemp(`${tmpdir()}/halonic-bundle-`);
      try {
        const first = await buildWorkerBundle(entryPoint);
        process.chdir(folder);
        const second = await buildWorkerBundle(entryPoint);
        expect(second.hash).toBe(first.hash);
      } finally {
        process.chdir(before);
        await rm(folder, { recursive: true, force: true });
      }
    });

    it("hashes the script's bytes with SHA-256 as lowercase hex", async () => {
      const { script, hash } = await buildWorkerBundle(entryPoint);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hash).toBe(createHash("sha256").update(Buffer.from(script, "utf8")).digest("hex"));
    });

    it("exports the Worker, its Durable Object classes and its container outbound entrypoint, and leaves cloudflare:workers to workerd", async () => {
      const { script } = await buildWorkerBundle(entryPoint);
      const exported = /^export \{([^}]*)\};?$/m.exec(script)?.[1] ?? "";
      // Cloudflare finds each class by the name it's exported under. esbuild renames a local binding
      // when two bundled modules declare the same name (the Worker's `RunObject` extends the
      // adapter's), so compare the exported names, not the local ones (`RunObject2 as RunObject`).
      expect(
        exported
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name !== "")
          .map((name) => name.split(" as ").at(-1))
          .sort(),
      ).toEqual([
        "ContainerOutbound",
        "CoordinationObject",
        "RoutinesObject",
        "RunContainerObject",
        "RunObject",
        "UsageObject",
        "default",
      ]);
      expect(script).toContain('from "cloudflare:workers"');
    });

    it("holds no absolute path, no source map and no token", async () => {
      const { script } = await buildWorkerBundle(entryPoint);
      // Any build-machine path, nested ones such as `/var/home/` or `/private/tmp/` included; only
      // the run container's fixed `/halonic/home/.claude` is let through.
      expect(script).not.toMatch(/(?<!\/halonic)\/(?:home|Users|paperclip|tmp)\//);
      // A drive letter on its own, then a name: not the `s:\/` inside the `https:\/\/` of a bundled pattern.
      expect(script).not.toMatch(/(?<![A-Za-z0-9])[A-Za-z]:\\[A-Za-z0-9_.-]/);
      expect(script).not.toContain("sourceMappingURL");
    });
  });

  describe("buildWorkerBundle failures", { timeout: BUNDLE_TEST_TIMEOUT_MS }, () => {
    it("names the import that can't be bundled", async () => {
      const folder = await mkdtemp(`${tmpdir()}/halonic-bundle-`);
      try {
        const entry = `${folder}/index.ts`;
        await writeFile(entry, 'import "halonic-no-such-package";\n');
        await expect(buildWorkerBundle(entry)).rejects.toThrow(/halonic-no-such-package/);
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    });

    it("refuses a package that isn't on the runtime list, and names it", async () => {
      const folder = await mkdtemp(`${tmpdir()}/halonic-bundle-`);
      try {
        // A package of our own making, so the test needs no outside library.
        await mkdir(`${folder}/node_modules/halonic-not-on-the-list`, { recursive: true });
        await writeFile(
          `${folder}/node_modules/halonic-not-on-the-list/index.js`,
          "export const answer = 42;\n",
        );
        const entry = `${folder}/index.ts`;
        await writeFile(
          entry,
          'import { answer } from "halonic-not-on-the-list";\nexport default answer;\n',
        );
        await expect(buildWorkerBundle(entry)).rejects.toThrow(/"halonic-not-on-the-list"/);
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    });

    it("builds the real Worker under the size limit", async () => {
      const { script } = await buildWorkerBundle(entryPoint);
      expect(gzipSync(script).byteLength).toBeLessThan(MAX_COMPRESSED_BYTES);
    });

    it("refuses a script over the size limit", async () => {
      await expect(buildWorkerBundle(entryPoint, { maxCompressedBytes: 1000 })).rejects.toThrow(
        /too big to upload/,
      );
    });
  });

  describe("hashScript", () => {
    it("is the SHA-256 of the UTF-8 bytes", () => {
      expect(hashScript("")).toBe(
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      );
      expect(hashScript("é")).toBe(
        createHash("sha256")
          .update(Buffer.from([0xc3, 0xa9]))
          .digest("hex"),
      );
    });
  });
});
