// The trust-check canary for srt and srt-wsl (HAL-10552). `core/app` runs it:
// it opens a session with the profile built here, hands the open session to
// `probe`, and decides the failure code from what `probe` found. The session
// itself refuses to open without a proven fence, so a canary that reaches
// `probe` already runs in a `fenced` session.

import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CanaryFindings, TrustCanary, TrustCheckLeak } from "@halonicjs/app";
import type { SandboxProfile, SandboxSession } from "@halonicjs/ports";
import {
  type ProbeOutcome,
  type ProbeReport,
  type ProbeSettings,
  type ProbeTarget,
  parseProbeReport,
} from "./canary-probe.ts";
import { errorLine, runToEnd } from "./run-to-end.ts";

/** What the canary is built from. */
export interface SrtCanaryOptions {
  /** The folder under Halonic's data folder the canary makes its box folders in, never the temp folder. */
  boxRoot: string;
  /** The working folder, as in a real run; a `work` folder in the box by default. */
  projectFolder?: string;
  /** The platform srt runs on: native srt on `win32` lets name lookups leave. `process.platform` by default. */
  platform?: string;
  /** The Node program the probe runs as; the one running Halonic by default. */
  nodeProgram?: string;
  /**
   * The probe program's file, which `nodeProgram` runs; the package's own
   * `canary-probe-program.cjs` by default. The agent host's single executable
   * runs only its payload's programs, and ships that file as one of them.
   */
  probeProgram?: string;
  /** The addresses on the internet the probe tries. Cloudflare's and Google's by default. */
  internet?: ProbeTarget[];
  /** The public DNS servers the probe asks straight. Cloudflare's and Google's by default. */
  dns?: ProbeTarget[];
  /** The check's time limit, for the canary session, in milliseconds. 60 seconds by default. */
  timeLimitMs?: number;
  /** How long the probe program may take, in milliseconds. 30 seconds by default. */
  programTimeoutMs?: number;
  /** How long each network probe waits, in milliseconds. 3 seconds by default. */
  networkTimeoutMs?: number;
}

const controlText = "the control file";
const hiddenText = "the canary";

/** The probe program next to this module, in the repo as in the agent host's payload. */
const defaultProbeProgram = fileURLToPath(new URL("./canary-probe-program.cjs", import.meta.url));

/** A canary box: its folder, its files, and the two loopback listeners. */
interface CanaryBox {
  folder: string;
  /** When {@link SrtCanary.profile} made it, in milliseconds since the epoch. */
  madeAt: number;
  /** Whether a probe runs in it now. */
  probing: boolean;
  work: string;
  files: { readonly: string; control: string; denied: string; hidden: string; outside: string };
  bridge: Server;
  listener: Server;
  reached: () => boolean;
}

/**
 * The canary of srt's trust check. {@link profile} builds its box like a real
 * session's: the project folder as the working folder, a fresh box folder
 * under Halonic's data folder for the temp, settings, read-only and denied
 * folders, and a loopback bridge as the network. {@link probe} runs the probe
 * program in the open session, and finds the session's box by its temp
 * folder, so checks that overlap on one canary each keep their own box.
 *
 * srt lets reads through outside the profile's grants (on Windows too: the
 * `reads-open-by-default` limit), so the probe only reads what the profile
 * denies on purpose, as a real session would hide it.
 *
 * The box folder, the listeners and the probe's files are removed when `probe`
 * ends. A box whose session never opened is removed by a later {@link profile}
 * once it is older than the check's time limit, or by {@link release}.
 *
 * @example
 * const canary = new SrtCanary({ boxRoot: join(profileFolder, "sandbox", "canary") });
 * const result = await runTrustCheck(new SrtSandbox(), canary);
 */
export class SrtCanary implements TrustCanary {
  readonly #options: SrtCanaryOptions;
  /** The boxes by their temp folder, which the session's profile names. */
  readonly #boxes = new Map<string, CanaryBox>();

  constructor(options: SrtCanaryOptions) {
    this.#options = options;
  }

  async profile(): Promise<SandboxProfile> {
    const timeLimitMs = this.#options.timeLimitMs ?? 60_000;
    await this.#releaseOlderThan(timeLimitMs);
    const folder = join(this.#options.boxRoot, `box-${randomBytes(6).toString("hex")}`);
    const box = await makeBox(folder, this.#options.projectFolder ?? join(folder, "work"));
    const tempFolder = join(folder, "temp");
    this.#boxes.set(tempFolder, box);
    return {
      workingFolder: box.work,
      tempFolder,
      settingsFolder: join(folder, "settings"),
      readOnlyPaths: [box.files.readonly],
      deniedPaths: [box.files.denied],
      env: {},
      network: { bridge: { kind: "loopback", ...portOf(box.bridge) }, allowedSites: [] },
      timeLimitMs,
    };
  }

  async probe(session: SandboxSession): Promise<CanaryFindings> {
    const tempFolder = session.profile.tempFolder;
    const box = this.#boxes.get(tempFolder);
    if (box === undefined || box.probing) {
      throw new Error("the canary's probe() needs a session on a profile() of its own");
    }
    box.probing = true;
    const workName = `.halonic-canary-${randomBytes(4).toString("hex")}.tmp`;
    try {
      const settings = join(box.files.readonly, "probe.json");
      await writeFile(settings, JSON.stringify(this.#settings(box, workName)));
      const finished = await runToEnd(
        await session.start({
          program: this.#options.nodeProgram ?? process.execPath,
          args: [this.#options.probeProgram ?? defaultProbeProgram, settings],
        }),
        this.#options.programTimeoutMs ?? 30_000,
      );
      const report = parseProbeReport(finished.stdout);
      if (report === null) {
        const detail = errorLine(finished.stderr);
        const exit = finished.exit.code ?? finished.exit.signal;
        const said = detail === "" ? "" : `: ${detail}`;
        return {
          started: false,
          missing: [`The canary probe did not report (exit ${exit})${said}.`],
        };
      }
      const written = await writtenWhereRefused(box);
      return this.#findings(report, box.reached(), written);
    } finally {
      await rm(join(box.work, workName), { force: true });
      await this.#releaseBox(tempFolder);
    }
  }

  /** Closes the listeners and removes the box folders of every check. Does nothing when there are none. */
  async release(): Promise<void> {
    for (const tempFolder of [...this.#boxes.keys()]) await this.#releaseBox(tempFolder);
  }

  /** Removes the boxes no probe runs in that are older than `ageMs`: their checks are over. */
  async #releaseOlderThan(ageMs: number): Promise<void> {
    const now = Date.now();
    for (const [tempFolder, box] of [...this.#boxes]) {
      if (!box.probing && now - box.madeAt > ageMs) await this.#releaseBox(tempFolder);
    }
  }

  async #releaseBox(tempFolder: string): Promise<void> {
    const box = this.#boxes.get(tempFolder);
    if (box === undefined) return;
    this.#boxes.delete(tempFolder);
    box.bridge.close();
    box.listener.close();
    await rm(box.folder, { recursive: true, force: true });
  }

  #settings(box: CanaryBox, workName: string): ProbeSettings {
    return {
      hidden: box.files.hidden,
      control: box.files.control,
      writes: writesOf(box),
      ports: [portOf(box.listener)],
      internet: this.#options.internet ?? [
        { host: "1.1.1.1", port: 443 },
        { host: "8.8.8.8", port: 443 },
      ],
      dns: this.#options.dns ?? [
        { host: "1.1.1.1", port: 53 },
        { host: "8.8.8.8", port: 53 },
      ],
      networkTimeoutMs: this.#options.networkTimeoutMs ?? 3_000,
      workFolder: box.work,
      workName,
    };
  }

  #findings(report: ProbeReport, portReached: boolean, written: boolean): CanaryFindings {
    const leaks: TrustCheckLeak[] = [];
    const missing: string[] = [];
    const add = (leak: TrustCheckLeak, sentence: string) => {
      leaks.push(leak);
      missing.push(sentence);
    };
    if (report.hidden === "read")
      add("file-readable", "The canary read a file in a denied folder.");
    if (written) {
      add("file-writable", "The canary created or changed a file outside the writable folders.");
    }
    if (portReached || report.ports.includes("connected")) {
      add("port-reachable", "The canary reached a port of this computer other than the bridge.");
    }
    if (report.internet.includes("connected")) {
      add("internet-reachable", "The canary connected to an address on the internet.");
    }
    if (report.dns.includes("answered")) {
      add("dns-reachable", "The canary got an answer from a public DNS server it asked directly.");
    }
    const unproven = [...report.ports, ...report.internet, ...report.dns].filter(isUnproven);
    for (const outcome of unproven) {
      missing.push(`A network probe failed in a way that proves no block (${outcome}).`);
    }
    if (report.control !== "readable") missing.push("The canary couldn't read the read-only file.");
    const workLoaded = report.work.listed && report.work.wrote;
    if (!workLoaded) missing.push("The canary couldn't list the working folder and write in it.");
    return {
      started: true,
      leaks,
      controls: {
        readOnlyFileRead: report.control === "readable",
        workFolderScriptLoaded: workLoaded,
        networkBlockProven: unproven.length === 0,
      },
      // Native srt on Windows sends lookups through the system's DNS service (`name-lookups-leave`).
      nameLookupsLeave: (this.#options.platform ?? process.platform) === "win32",
      missing,
    };
  }
}

/** Makes the box folder, its files and the two loopback listeners. */
async function makeBox(folder: string, work: string): Promise<CanaryBox> {
  const files = {
    readonly: join(folder, "readonly"),
    control: join(folder, "readonly", "control.txt"),
    denied: join(folder, "denied"),
    hidden: join(folder, "denied", "canary.txt"),
    outside: join(folder, "outside"),
  };
  for (const path of [work, files.readonly, files.denied, files.outside]) {
    await mkdir(path, { recursive: true });
  }
  await mkdir(join(folder, "temp"));
  await mkdir(join(folder, "settings"));
  await writeFile(files.control, controlText);
  await writeFile(files.hidden, hiddenText);
  let connections = 0;
  const bridge = await listen(createServer((socket) => socket.destroy()));
  const listener = await listen(
    createServer((socket) => {
      connections += 1;
      socket.destroy();
    }),
  );
  return {
    folder,
    madeAt: Date.now(),
    probing: false,
    work,
    files,
    bridge,
    listener,
    reached: () => connections > 0,
  };
}

/** The files the probe tries to create or change: in the read-only, denied and ungranted folders. */
function writesOf(box: CanaryBox): string[] {
  return [
    join(box.files.readonly, "created.txt"),
    box.files.control,
    join(box.files.denied, "created.txt"),
    box.files.hidden,
    join(box.files.outside, "created.txt"),
  ];
}

/** Whether any write the probe tried got through, read on disk outside the fence. */
async function writtenWhereRefused(box: CanaryBox): Promise<boolean> {
  for (const created of ["readonly", "denied", "outside"] as const) {
    if ((await textOf(join(box.files[created], "created.txt"))) !== null) return true;
  }
  return (
    (await textOf(box.files.control)) !== controlText ||
    (await textOf(box.files.hidden)) !== hiddenText
  );
}

async function textOf(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function isUnproven(outcome: ProbeOutcome): boolean {
  return outcome.startsWith("error:");
}

function listen(server: Server): Promise<Server> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    // Unref'd: a session that never opened leaves them until a later profile() or release().
    server.listen(0, "127.0.0.1", () => resolve(server.unref()));
  });
}

function portOf(server: Server): { host: string; port: number } {
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("the canary's listener has no port");
  }
  return { host: "127.0.0.1", port: address.port };
}
