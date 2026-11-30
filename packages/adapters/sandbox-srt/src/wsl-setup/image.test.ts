import { readFileSync } from "node:fs";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FAKE_IMAGE_SHA256, type FakeWsl, fakeWsl } from "./fake-wsl-host.test-helper.ts";
import { imageVersion, WSL_IMAGE_MIN } from "./runtime.ts";
import { WslSetup } from "./setup.ts";
import { HALONIC_DISTRO, memoryWslSetupStore } from "./state.ts";

// A distro Halonic imported, with Studio's runtime current and another distro the default.
function importedDistro(image: string) {
  const fake = fakeWsl();
  fake.machine.installed = true;
  fake.machine.runtime = "0.1.0+0123456789ab";
  fake.machine.image = image;
  fake.distros.push(
    { name: HALONIC_DISTRO, state: "Stopped", version: 2, isDefault: false },
    { name: "Ubuntu", state: "Stopped", version: 2, isDefault: true },
  );
  return fake;
}

function savedStore() {
  return memoryWslSetupStore({
    step: "done",
    importedDistro: { name: HALONIC_DISTRO, location: "%LOCALAPPDATA%\\Halonic\\wsl" },
  });
}

function setupOn(fake: FakeWsl, minImage?: number, store = savedStore()) {
  return new WslSetup({
    host: fake.host,
    store,
    location: "%LOCALAPPDATA%\\Halonic\\wsl",
    rootfs: "image.tar.gz",
    rootfsSha256: FAKE_IMAGE_SHA256,
    resumeCommand: '"Halonic.exe" --resume-sandbox-setup',
    runtime: { version: "0.1.0+0123456789ab", sha256: "ab".repeat(32), archive: "runtime.tar.gz" },
    ...(minImage === undefined ? {} : { minImage }),
  });
}

const imports = (fake: FakeWsl) => fake.calls.filter((call) => call.startsWith("wsl --import"));
const unregisters = (fake: FakeWsl) => fake.calls.filter((call) => call.includes("--unregister"));

verifies("sandbox-srt.wsl-setup", () => {
  describe("the image version (HAL-15161)", () => {
    it("reports nothing when the distro's image is new enough", async () => {
      const fake = importedDistro("3");

      expect(await setupOn(fake, 3).run()).toEqual({ outcome: "done", residuals: [] });
    });

    it("upgrades a distro on image 2: a backup, then the pinned image again (HAL-22304)", async () => {
      const fake = importedDistro("2");
      const store = savedStore();

      expect(await setupOn(fake, 3, store).run()).toEqual({ outcome: "done", residuals: [] });
      expect(fake.calls).toEqual(
        expect.arrayContaining([
          "wsl --export halonic %LOCALAPPDATA%\\Halonic\\wsl-image-2.tar",
          "wsl --unregister halonic",
          "wsl --import halonic %LOCALAPPDATA%\\Halonic\\wsl image.tar.gz --version 2",
        ]),
      );
      expect(fake.calls.indexOf("wsl --unregister halonic")).toBeGreaterThan(
        fake.calls.findIndex((call) => call.startsWith("wsl --export")),
      );
      expect(fake.machine.image).toBe("3");
      expect((await store.load()).importedDistro?.name).toBe(HALONIC_DISTRO);
    });

    it("upgrades an image from before the version, which counts as image 0", async () => {
      const fake = importedDistro("");

      expect(await setupOn(fake).run()).toEqual({ outcome: "done", residuals: [] });
      expect(imports(fake)).toHaveLength(1);
    });

    it("keeps the distro and fails with image-upgrade-failed when the backup fails", async () => {
      const fake = importedDistro("2");
      fake.machine.exportCode = 1;

      expect(await setupOn(fake, 3).run()).toMatchObject({
        outcome: "failed",
        code: "image-upgrade-failed",
        reason: "other",
      });
      expect(unregisters(fake)).toHaveLength(0);
      expect(imports(fake)).toHaveLength(0);
    });

    it("fails with image-upgrade-failed and imports nothing when the unregister fails", async () => {
      const fake = importedDistro("2");
      fake.machine.unregisterCode = 1;

      expect(await setupOn(fake, 3).run()).toMatchObject({
        outcome: "failed",
        code: "image-upgrade-failed",
        detail: "wsl --unregister ended with 1: in use",
      });
      expect(imports(fake)).toHaveLength(0);
    });

    it("keeps the distro when its image version can't be read", async () => {
      const fake = importedDistro("2");
      fake.machine.statusFails = true;

      expect(await setupOn(fake, 3).run()).toEqual({
        outcome: "done",
        residuals: ["image-outdated"],
      });
      expect(fake.calls.filter((call) => call.startsWith("wsl --export"))).toHaveLength(0);
      expect(unregisters(fake)).toHaveLength(0);
    });

    it("keeps a current distro when wsl.exe prints a line before the status (HAL-22304)", async () => {
      const fake = importedDistro("3");
      fake.machine.statusPreamble = "wsl: A localhost proxy configuration was detected";

      expect(await setupOn(fake, 3).run()).toEqual({ outcome: "done", residuals: [] });
      expect(fake.calls.filter((call) => call.startsWith("wsl --export"))).toHaveLength(0);
      expect(unregisters(fake)).toHaveLength(0);
    });

    it("keeps the distro and fails with image-upgrade-failed when the backup is empty", async () => {
      const fake = importedDistro("2");
      fake.machine.exportedSize = 0;

      expect(await setupOn(fake, 3).run()).toMatchObject({
        outcome: "failed",
        code: "image-upgrade-failed",
        reason: "other",
      });
      expect(unregisters(fake)).toHaveLength(0);
      expect(imports(fake)).toHaveLength(0);
    });

    it("upgrades once a run, and reports a pinned image that is still too old", async () => {
      const fake = importedDistro("2");
      fake.machine.importedImage = "2";

      expect(await setupOn(fake, 3).run()).toEqual({
        outcome: "done",
        residuals: ["image-outdated"],
      });
      expect(imports(fake)).toHaveLength(1);
    });

    it("asks for no image newer than the one the repo builds", () => {
      const built = readFileSync(
        new URL("../../../../../infra/wsl-image/image-version", import.meta.url),
        "utf8",
      );

      expect(WSL_IMAGE_MIN).toBeLessThanOrEqual(Number(built.trim()));
    });
  });

  describe("imageVersion", () => {
    it("reads the image version from the updater's status", () => {
      expect(
        imageVersion('{"current":"1.2.0","previous":"","securityUpdated":"","image":"12"}\n'),
      ).toBe(12);
    });

    it("reads the status from its own line when wsl.exe prints another line too", () => {
      expect(imageVersion('wsl: a warning\r\n{"current":"1.2.0","image":"3"}\r\n')).toBe(3);
    });

    it.each([
      '{"current":"1.2.0","previous":"","securityUpdated":""}',
      '{"image":""}',
      '{"image":2}',
      '{"image":"2.1"}',
      '{"image":"-1"}',
    ])("counts %j as image 0", (output) => {
      expect(imageVersion(output)).toBe(0);
    });

    it.each(["", "null", "[]", "not json", "wsl: a warning\n"])(
      "reads no image version from %j",
      (output) => {
        expect(imageVersion(output)).toBeNull();
      },
    );
  });
});
