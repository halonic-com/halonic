import { createHash } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAKE_IMAGE_SHA256, type FakeWsl, fakeWsl } from "./fake-wsl-host.test-helper.ts";
import { importFromStream, type RunWithInput } from "./import-stream.ts";
import { WslSetup } from "./setup.ts";
import { HALONIC_DISTRO, memoryWslSetupStore } from "./state.ts";

/** A machine with WSL and no distro, so the next run imports. */
function readyToImport(): FakeWsl {
  const fake = fakeWsl();
  fake.machine.installed = true;
  return fake;
}

function setupOn(fake: FakeWsl, store = memoryWslSetupStore()) {
  return new WslSetup({
    host: fake.host,
    store,
    location: "%LOCALAPPDATA%\\Halonic\\wsl",
    rootfs: "image.tar.gz",
    rootfsSha256: FAKE_IMAGE_SHA256,
    resumeCommand: '"Halonic.exe" --resume-sandbox-setup',
    runtime: "left-to-shell",
  });
}

/** A program that reads its whole input, as `wsl --import` does, and keeps what it read. */
function readsAll(seen: { args: string[]; bytes: Buffer }): RunWithInput {
  return async (_file, args, input) => {
    seen.args = args;
    const chunks: Buffer[] = [];
    try {
      for await (const chunk of input) chunks.push(chunk as Buffer);
    } catch (error) {
      // An input that ends in an error is a broken tar to WSL.
      return { code: 1, output: String(error) };
    }
    seen.bytes = Buffer.concat(chunks);
    return { code: 0, output: "" };
  };
}

verifies("sandbox-srt.wsl-image-checked", () => {
  describe("the setup's check of the imported image", () => {
    it("goes on to the check when the imported bytes are the pinned image", async () => {
      const fake = readyToImport();
      const store = memoryWslSetupStore();

      const result = await setupOn(fake, store).run();

      expect(result.outcome).toBe("done");
      expect(fake.calls).not.toContain(`wsl --unregister ${HALONIC_DISTRO}`);
      expect((await store.load()).importedDistro?.name).toBe(HALONIC_DISTRO);
    });

    it("unregisters a distro whose image doesn't match, before anything starts in it", async () => {
      const fake = readyToImport();
      fake.machine.imageSha256 = "0d".repeat(32);
      const store = memoryWslSetupStore();

      const result = await setupOn(fake, store).run();

      expect(result).toMatchObject({ outcome: "failed", code: "image-mismatch", reason: "other" });
      const imported = fake.calls.findIndex((call) => call.startsWith("wsl --import"));
      expect(fake.calls[imported + 1]).toBe(`wsl --unregister ${HALONIC_DISTRO}`);
      expect(fake.calls.filter((call) => call.startsWith("in distro:"))).toEqual([]);
      expect(fake.distros).toEqual([]);
      expect((await store.load()).importedDistro).toBeUndefined();
    });

    it("unregisters it too when the import didn't read the image to its end", async () => {
      const fake = readyToImport();
      fake.machine.imageSha256 = null;

      const result = await setupOn(fake).run();

      expect(result).toMatchObject({ outcome: "failed", code: "image-mismatch" });
      expect(fake.calls).toContain(`wsl --unregister ${HALONIC_DISTRO}`);
      expect(fake.calls.filter((call) => call.startsWith("in distro:"))).toEqual([]);
    });

    it("unregisters nothing when WSL refuses the import, even if the list call failed", async () => {
      const fake = readyToImport();
      fake.distros.push({ name: HALONIC_DISTRO, state: "Stopped", version: 2, isDefault: true });
      fake.machine.listFails = true;

      const result = await setupOn(fake).run();

      expect(result).toMatchObject({ outcome: "failed", code: "import-failed" });
      expect(fake.calls.filter((call) => call.startsWith("wsl --unregister"))).toEqual([]);
      expect(fake.distros.map((distro) => distro.name)).toEqual([HALONIC_DISTRO]);
    });

    it("unregisters nothing when the import ends with an error", async () => {
      const fake = readyToImport();
      fake.machine.imageSha256 = "0d".repeat(32);
      fake.machine.importCode = 1;

      const result = await setupOn(fake).run();

      expect(result).toMatchObject({ outcome: "failed", code: "import-failed" });
      expect(fake.calls.filter((call) => call.startsWith("wsl --unregister"))).toEqual([]);
    });
  });

  describe("the import's stream", () => {
    let folder: string;
    beforeEach(async () => {
      folder = await mkdtemp(join(tmpdir(), "acme-image-"));
    });
    afterEach(async () => {
      await rm(folder, { recursive: true, force: true });
    });

    it("hashes the packed image it reads and hands WSL the unpacked tar on standard input", async () => {
      const tar = Buffer.from("acme tar bytes ".repeat(4096));
      const packed = gzipSync(tar);
      const image = join(folder, "halonic-wsl.tar.gz");
      await writeFile(image, packed);
      const seen = { args: [] as string[], bytes: Buffer.alloc(0) };

      const location = join(folder, "loc");

      const result = await importFromStream(readsAll(seen), "wsl.exe", "halonic", location, image);

      expect(result.sha256).toBe(createHash("sha256").update(packed).digest("hex"));
      expect(result.code).toBe(0);
      expect(seen.args).toEqual(["--import", "halonic", location, "-", "--version", "2"]);
      expect(seen.bytes.equals(tar)).toBe(true);
    });

    it("has no hash when WSL stops reading before the end", async () => {
      const image = join(folder, "halonic-wsl.tar.gz");
      // Bytes that don't compress, so the image is far bigger than one read.
      await writeFile(image, gzipSync(randomish(4 * 1024 * 1024)));
      const stopsEarly: RunWithInput = async () => ({ code: 1, output: "stopped" });

      const location = join(folder, "loc");

      const result = await importFromStream(stopsEarly, "wsl.exe", "halonic", location, image);

      expect(result.sha256).toBeNull();
      expect(result.code).toBe(1);
    });

    it("has no hash when the image can't be read", async () => {
      const seen = { args: [] as string[], bytes: Buffer.alloc(0) };
      const missing = join(folder, "missing.tar.gz");

      const location = join(folder, "loc");

      const result = await importFromStream(
        readsAll(seen),
        "wsl.exe",
        "halonic",
        location,
        missing,
      );

      expect(result.sha256).toBeNull();
    });

    // HAL-22188: WSL makes only the last folder of the location; with `Halonic\wsl` missing it
    // ended with "The system cannot find the path specified" and no distro.
    it("makes the location and its missing parent folders before WSL starts", async () => {
      const image = join(folder, "halonic-wsl.tar.gz");
      await writeFile(image, gzipSync(Buffer.from("acme tar bytes")));
      const location = join(folder, "Halonic", "wsl", "halonic");
      let existedAtStart = false;
      const checksFolder: RunWithInput = async (file, args, input) => {
        existedAtStart = (await stat(location)).isDirectory();
        return readsAll({ args: [], bytes: Buffer.alloc(0) })(file, args, input);
      };

      const result = await importFromStream(checksFolder, "wsl.exe", "halonic", location, image);

      expect(existedAtStart).toBe(true);
      expect(result.code).toBe(0);
    });

    it("doesn't start WSL and says why when the location can't be made", async () => {
      const image = join(folder, "halonic-wsl.tar.gz");
      await writeFile(image, gzipSync(Buffer.from("acme tar bytes")));
      // A file where a parent folder should be.
      const blocked = join(folder, "Halonic");
      await writeFile(blocked, "acme");
      const seen = { args: [] as string[], bytes: Buffer.alloc(0) };

      const result = await importFromStream(
        readsAll(seen),
        "wsl.exe",
        "halonic",
        join(blocked, "wsl", "halonic"),
        image,
      );

      expect(seen.args).toEqual([]);
      expect(result.code).toBeNull();
      expect(result.sha256).toBeNull();
      expect(result.output).toMatch(/couldn't make the distro's folder/);
    });
  });
});

/** Bytes that gzip can't shrink much: each block is the SHA-256 of the one before. */
function randomish(size: number): Buffer {
  const out = Buffer.alloc(size);
  let block = createHash("sha256").update("acme").digest();
  for (let at = 0; at < size; at += block.length) {
    block.copy(out, at);
    block = createHash("sha256").update(block).digest();
  }
  return out;
}
