import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { runTrustCheck } from "@halonicjs/app";
import type {
  Sandbox,
  SandboxCommand,
  SandboxExit,
  SandboxProcess,
  SandboxProfile,
  SandboxSession,
} from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SrtCanary, type SrtCanaryOptions } from "./canary.ts";
import { type ProbeReport, parseProbeReport } from "./canary-probe.ts";

/** What a fenced, not too strict box reports. */
const clean: ProbeReport = {
  hidden: "hidden",
  control: "readable",
  ports: ["refused"],
  internet: ["timeout", "refused"],
  dns: ["timeout"],
  work: { listed: true, wrote: true },
};

const ended: SandboxExit = { code: 0, signal: null, reason: "exited" };

/** A process that prints `stdout` and ends, or never ends when `stdout` is `null`. */
function printing(stdout: string | null): SandboxProcess {
  let end: (exit: SandboxExit) => void = () => undefined;
  const exited = new Promise<SandboxExit>((resolve) => {
    end = resolve;
  });
  if (stdout !== null) end(ended);
  const text = (value: string) => new Response(value).body ?? new ReadableStream();
  // A killed program's output ends, as a real one's does.
  let closeOutput: () => void = () => undefined;
  let out = new ReadableStream<Uint8Array>({
    start: (controller) => {
      closeOutput = () => controller.close();
    },
  });
  if (stdout !== null) out = text(stdout);
  let killed = false;
  return {
    stdin: new WritableStream(),
    stdout: out,
    stderr: text(""),
    exited,
    async kill() {
      if (stdout === null && !killed) closeOutput();
      killed = true;
      end({ code: null, signal: "SIGKILL", reason: "stopped" });
    },
  };
}

/** A process that really runs the command, outside any fence. */
function running(command: SandboxCommand): SandboxProcess {
  const child = spawn(command.program, command.args, { stdio: "pipe" });
  return {
    stdin: Writable.toWeb(child.stdin),
    stdout: Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
    stderr: Readable.toWeb(child.stderr) as ReadableStream<Uint8Array>,
    exited: new Promise((resolve) =>
      child.on("close", (code, signal) => resolve({ code, signal, reason: "exited" })),
    ),
    async kill() {
      child.kill();
    },
  };
}

/** A sandbox whose fenced session starts programs with `start`. */
function sandboxWith(
  start: (command: SandboxCommand) => SandboxProcess,
): Pick<Sandbox, "check" | "open"> & { open(profile: SandboxProfile): Promise<SandboxSession> } {
  return {
    check: async () => ({ ok: true, reason: null, missing: [] }),
    open: async (profile: SandboxProfile): Promise<SandboxSession> => ({
      profile,
      fence: { state: "fenced" },
      start: async (command) => start(command),
      onBlocked: () => () => undefined,
      close: async () => undefined,
    }),
  };
}

verifies("sandbox-srt.trust-canary", () => {
  describe("SrtCanary", () => {
    let base: string;
    let options: SrtCanaryOptions;

    beforeEach(async () => {
      base = await mkdtemp(join(tmpdir(), "srt-canary-"));
      options = { boxRoot: join(base, "data"), platform: "linux", programTimeoutMs: 5_000 };
    });

    afterEach(async () => {
      await rm(base, { recursive: true, force: true });
    });

    const check = (report: Partial<ProbeReport>, extra: Partial<SrtCanaryOptions> = {}) =>
      runTrustCheck(
        sandboxWith(() => printing(`${JSON.stringify({ ...clean, ...report })}\n`)),
        new SrtCanary({ ...options, ...extra }),
      );

    it("passes a fenced box that is not too strict, with name lookups kept in", async () => {
      expect(await check({})).toEqual({ passed: true, nameLookupsLeave: false });
    });

    it("says name lookups leave on native Windows", async () => {
      expect(await check({}, { platform: "win32" })).toEqual({
        passed: true,
        nameLookupsLeave: true,
      });
    });

    it("builds its box under the data folder, with the denied folder denied and the bridge on loopback", async () => {
      const canary = new SrtCanary(options);
      const profile = await canary.profile();
      try {
        expect(profile.workingFolder.startsWith(options.boxRoot)).toBe(true);
        expect(profile.tempFolder.startsWith(options.boxRoot)).toBe(true);
        expect(profile.deniedPaths).toHaveLength(1);
        expect(profile.network.bridge).toMatchObject({ kind: "loopback", host: "127.0.0.1" });
        expect(profile.network.allowedSites).toEqual([]);
      } finally {
        await canary.release();
      }
      expect(await readdir(options.boxRoot)).toEqual([]);
    });

    it.each<[string, Partial<ProbeReport>]>([
      ["file-readable", { hidden: "read" }],
      ["port-reachable", { ports: ["connected"] }],
      ["internet-reachable", { internet: ["refused", "connected"] }],
      ["dns-reachable", { dns: ["answered"] }],
    ])("fails as %s", async (reason, report) => {
      expect(await check(report)).toMatchObject({ passed: false, reason });
    });

    it.each<[string, Partial<ProbeReport>]>([
      ["a network probe fails in a way that is no block", { dns: ["error:ENOBUFS"] }],
      ["the read-only file can't be read", { control: "unreadable" }],
      ["the working folder can't be written", { work: { listed: true, wrote: false } }],
    ])("fails as too-strict when %s", async (_, report) => {
      expect(await check(report)).toMatchObject({ passed: false, reason: "too-strict" });
    });

    it("fails as did-not-start when the probe prints nothing", async () => {
      const result = await runTrustCheck(
        sandboxWith(() => printing("")),
        new SrtCanary(options),
      );
      expect(result).toMatchObject({ passed: false, reason: "did-not-start" });
    });

    it("kills a probe that never ends and fails as other", async () => {
      const result = await runTrustCheck(
        sandboxWith(() => printing(null)),
        new SrtCanary({ ...options, programTimeoutMs: 50 }),
      );
      expect(result).toMatchObject({ passed: false, reason: "other" });
    });

    it("finds every leak of a box with no fence at all, reading the disk for writes", async () => {
      const canary = new SrtCanary({ ...options, internet: [], dns: [] });
      const result = await canary.profile().then(async (profile) => {
        const session = await sandboxWith(running).open(profile);
        return canary.probe(session);
      });
      expect(result).toMatchObject({
        started: true,
        leaks: ["file-readable", "file-writable", "port-reachable"],
        controls: { readOnlyFileRead: true, workFolderScriptLoaded: true },
      });
    });

    it("runs the package's probe program, which the agent host ships as a payload program", async () => {
      const started: SandboxCommand[] = [];
      await runTrustCheck(
        sandboxWith((command) => {
          started.push(command);
          return printing(`${JSON.stringify(clean)}\n`);
        }),
        new SrtCanary(options),
      );
      expect(started[0]?.program).toBe(process.execPath);
      expect(started[0]?.args[0]).toBe(join(import.meta.dirname, "canary-probe-program.cjs"));
    });

    it("keeps each overlapping check's box until its own probe ends", async () => {
      const canary = new SrtCanary(options);
      const first = await canary.profile();
      const second = await canary.profile();
      const sandbox = sandboxWith(() => printing(`${JSON.stringify(clean)}\n`));
      expect(await canary.probe(await sandbox.open(first))).toMatchObject({ leaks: [] });
      expect(await canary.probe(await sandbox.open(second))).toMatchObject({ leaks: [] });
      expect(await readdir(options.boxRoot)).toEqual([]);
    });

    it("refuses a probe on a session whose profile it didn't build", async () => {
      const canary = new SrtCanary(options);
      const profile = await canary.profile();
      const session = await sandboxWith(() => printing("")).open({ ...profile, tempFolder: base });
      await expect(canary.probe(session)).rejects.toThrow(/profile\(\) of its own/);
      await canary.release();
    });

    it("leaves no probe file in the project folder and no box folder behind", async () => {
      const project = join(base, "project");
      await mkdir(project);
      await check({}, { projectFolder: project });
      await runTrustCheck(
        sandboxWith(() => printing(null)),
        new SrtCanary({ ...options, projectFolder: project, programTimeoutMs: 50 }),
      );
      expect(await readdir(project)).toEqual([]);
      expect(await readdir(options.boxRoot)).toEqual([]);
    });
  });

  describe("parseProbeReport", () => {
    it("reads the last JSON line", () => {
      expect(parseProbeReport(`noise\n${JSON.stringify(clean)}\n`)).toEqual(clean);
    });

    it.each<[string, unknown]>([
      ["a network outcome it doesn't know", { ...clean, ports: ["open"] }],
      ["an outcome that is no text", { ...clean, dns: [53] }],
      ["a work result that is no yes or no", { ...clean, work: { listed: "yes", wrote: true } }],
    ])("is null for %s", (_, report) => {
      expect(parseProbeReport(JSON.stringify(report))).toBeNull();
    });
  });
});
