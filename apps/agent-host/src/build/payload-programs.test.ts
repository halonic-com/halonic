import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { SrtCanary } from "@halonicjs/adapter-sandbox-srt";
import type { SandboxCommand, SandboxSession } from "@halonicjs/ports";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { payloadFolder, payloadProgram, unpackPayload } from "../main.ts";
import type { PayloadManifest } from "../payload-manifest.ts";
import { payloadPrograms } from "./payload-programs.ts";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");

let profile: string;

beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), "agent-host-programs-"));
});

afterEach(() => {
  rmSync(profile, { recursive: true, force: true });
});

/** The program and script srt's trust canary starts in its session. */
async function canaryCommand(): Promise<SandboxCommand> {
  const canary = new SrtCanary({ boxRoot: join(profile, "canary"), platform: "linux" });
  const started: SandboxCommand[] = [];
  const profileOfCanary = await canary.profile();
  const session: SandboxSession = {
    profile: profileOfCanary,
    fence: { state: "fenced" },
    start: async (command) => {
      started.push(command);
      throw new Error("stop after the start");
    },
    onBlocked: () => () => undefined,
    close: async () => undefined,
  };
  await expect(canary.probe(session)).rejects.toThrow(/stop after the start/);
  const [command] = started;
  if (command === undefined) throw new Error("the canary started nothing");
  return command;
}

describe("payloadPrograms", () => {
  it("has the probe program srt's trust canary starts with the executable", async () => {
    const command = await canaryCommand();
    expect(command.program).toBe(process.execPath);
    const script = relative(repoRoot, command.args[0] ?? "")
      .split(sep)
      .join("/");
    expect(payloadPrograms).toContain(script);
  });

  it("lets the executable run the canary's probe program from the unpacked payload", async () => {
    const command = await canaryCommand();
    const script = relative(repoRoot, command.args[0] ?? "")
      .split(sep)
      .join("/");
    const text = "probe";
    const manifest: PayloadManifest = {
      digest: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
      entry: script,
      programs: [...payloadPrograms],
      packages: {},
      files: [
        {
          path: script,
          sha256: createHash("sha256").update(text).digest("hex"),
          size: text.length,
          executable: false,
        },
      ],
    };
    const folder = payloadFolder(profile, "1.2.3", manifest);
    unpackPayload(folder, manifest, () => new TextEncoder().encode(text));
    const unpacked = join(folder, ...script.split("/"));
    expect(payloadProgram(unpacked, "1.2.3", manifest)).toBe(unpacked);
  });
});
