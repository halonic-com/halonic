import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type HostIo, runExecutable } from "./host.ts";
import { payloadFolder, unpackPayload } from "./main.ts";
import type { PayloadManifest } from "./payload-manifest.ts";
import { timingLine } from "./start-timing.ts";

let profile: string;

beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), "agent-host-start-timing-"));
});

afterEach(() => {
  rmSync(profile, { recursive: true, force: true });
});

/** An Acme payload of one file. */
const text = "export function run() {}";
const manifest: PayloadManifest = {
  digest: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
  entry: "apps/agent-host/src/host.ts",
  programs: [],
  packages: {},
  files: [
    {
      path: "apps/agent-host/src/host.ts",
      sha256: createHash("sha256").update(text).digest("hex"),
      size: text.length,
      executable: false,
    },
  ],
};
const readAsset = () => new TextEncoder().encode(text);
const started = { payloadCheckMs: 12.6, held: "digests", moduleLoadMs: 340.2 } as const;

/** Runs the executable's host with `args`, and gives back what it wrote to stderr. */
async function stderrOf(args: readonly string[]): Promise<string[]> {
  const errors: string[] = [];
  const io: HostIo = {
    input: new PassThrough(),
    write: () => {},
    writeError: (line: string) => errors.push(line),
    takeOutput: () => new PassThrough(),
  };
  await runExecutable(args, "1.2.3", { io }, started);
  return errors;
}

verifies("agent-host.start-timing", () => {
  describe("timingLine", () => {
    it("names the steps and whole milliseconds only", () => {
      expect(timingLine(started)).toBe(
        "timings: payload check 13 ms (digests), module load 340 ms",
      );
    });
  });

  describe("runExecutable", () => {
    // Each of these is refused right after the line, so the test serves nothing.
    it("writes the times first when it starts as the engine", async () => {
      const errors = await stderrOf(["--engine"]);
      expect(errors[0]).toBe(`${timingLine(started)}\n`);
    });

    it("writes the times first when it starts as the full host", async () => {
      const errors = await stderrOf(["--sweep-root", "acme"]);
      expect(errors[0]).toBe(`${timingLine(started)}\n`);
      expect(errors).toHaveLength(2);
    });

    it("writes the times first when it starts as messaging-only", async () => {
      const errors = await stderrOf(["--messaging-only", "--sweep-root", "acme"]);
      expect(errors[0]).toBe(`${timingLine(started)}\n`);
      expect(errors).toHaveLength(2);
    });

    it("never writes them for --version or a sandbox command's answer", async () => {
      expect(await stderrOf(["--version"])).toEqual([]);
      const check = await stderrOf(["--sandbox-check"]);
      expect(check.some((line) => line.startsWith("timings:"))).toBe(false);
    });
  });

  describe("unpackPayload", () => {
    it("says it unpacked a new folder, then that a later launch checked its digests", () => {
      const folder = payloadFolder(profile, "1.2.3", manifest);
      expect(unpackPayload(folder, manifest, readAsset)).toBe("unpacked");
      expect(unpackPayload(folder, manifest, readAsset)).toBe("digests");
    });

    it("says unpacked when another launch unpacked the same folder first, since it unpacked too", () => {
      const folder = payloadFolder(profile, "1.2.3", manifest);
      let other = false;
      const racing = () => {
        // Another launch finishes first, while this one is still unpacking.
        if (!other) {
          other = true;
          unpackPayload(folder, manifest, readAsset);
        }
        return readAsset();
      };
      expect(unpackPayload(folder, manifest, racing)).toBe("unpacked");
    });
  });
});
