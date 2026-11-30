import { type ChildProcessByStdio, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable, type Writable } from "node:stream";
import { afterEach, beforeEach, expect, it } from "vitest";
import { executableName } from "../src/build/build-sea.ts";
import type { Handshake } from "../src/host.ts";

// The packed agent host opens a fenced session itself (HAL-22016). sandbox-srt
// proves the fence with a probe script it starts with `process.execPath`,
// which in the single executable is the host, not Node. The host must
// recognise the probe and run it, or every session it opens reads
// `not-fenced`. The test serves the executable on loopback and opens a
// session as Studio does: a bridge, a profile the host builds, then the
// session. Runs with `pnpm test:fence` after `pnpm build:sea` in the sandbox
// CI jobs, and never skips.

const executable = join(import.meta.dirname, "..", "dist", executableName(process.platform));

let top: string;
let workspace: string;
let profileRoot: string;
let host: ChildProcessByStdio<Writable, Readable, null> | undefined;

beforeEach(async () => {
  // A short place: srt's proxy sockets must stay under macOS's path limit.
  top = await realpath(await mkdtemp(join("/tmp", "hes-")));
  workspace = join(top, "acme");
  profileRoot = join(top, "profile");
  await mkdir(workspace, { recursive: true });
  await mkdir(profileRoot, { recursive: true });
});

afterEach(async () => {
  host?.kill();
  host = undefined;
  await rm(top, { recursive: true, force: true });
});

/** Serves the executable on loopback for the workspace and returns its handshake. */
async function serve(): Promise<Handshake> {
  if (!existsSync(executable)) {
    throw new Error(`No agent host executable at ${executable}: run \`pnpm build:sea\` first.`);
  }
  const args = ["--profile-folder", profileRoot, "--sweep-root", workspace];
  host = spawn(executable, args, { stdio: ["pipe", "pipe", "inherit"] });
  const [line] = (await once(createInterface({ input: host.stdout }), "line")) as [string];
  return JSON.parse(line) as Handshake;
}

it("opens a fenced session from the built executable", async () => {
  const handshake = await serve();
  const headers = {
    authorization: `Bearer ${handshake.token}`,
    "content-type": "application/json",
  };
  const post = async (path: string, body: unknown) => {
    const response = await fetch(`${handshake.url}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const answer = (await response.json()) as Record<string, unknown>;
    if (response.status !== 200) {
      throw new Error(`${path} answered ${response.status}: ${JSON.stringify(answer)}`);
    }
    return answer;
  };

  // The bridge lives as long as its stream stays open, so the stream is read only for its first line.
  const opening = new AbortController();
  const bridgeStream = await fetch(`${handshake.url}/v1/bridge/open`, {
    method: "POST",
    headers,
    body: JSON.stringify({ runId: "run_1", agentId: "writer", providers: {}, prices: {} }),
    signal: opening.signal,
  });
  if (bridgeStream.body === null) throw new Error("The bridge answered without a stream.");
  const [first] = (await once(
    createInterface({ input: Readable.fromWeb(bridgeStream.body) }),
    "line",
  )) as [string];
  const opened = JSON.parse(first) as { type: string; bridge?: string };
  if (opened.type !== "opened" || opened.bridge === undefined) {
    throw new Error(`The bridge didn't open: ${first}`);
  }

  try {
    const writer = {
      runId: "run_1",
      hubId: "hub_1",
      agentId: "writer",
      harness: "claude-code",
      workingFolder: null,
      allowedSites: [],
      filesFolder: null,
    };
    const { profile } = await post("/v1/harnesses/profile", {
      workspace,
      agent: writer,
      bridge: opened.bridge,
      instructionsFolder: null,
    });
    const { session, fence } = await post("/v1/sandbox/sessions/open", { profile });
    await post("/v1/sandbox/sessions/close", { session });
    expect(fence).toEqual({ state: "fenced" });
  } finally {
    await post("/v1/bridge/close", { bridge: opened.bridge });
    opening.abort();
  }
});
