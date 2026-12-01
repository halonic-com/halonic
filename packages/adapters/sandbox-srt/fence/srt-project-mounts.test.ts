import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SandboxSession } from "@halonicjs/ports";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SrtSandbox } from "../src/srt-sandbox.ts";

async function read(stream: ReadableStream<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of stream) text += decoder.decode(chunk, { stream: true });
  return text + decoder.decode();
}

/**
 * A session working in a Windows-drive project, mounted alone at
 * `/mnt/halonic/<name>` (HAL-22662). The whole mounts folder stays denied as a
 * shared folder; only the session's own mount is allowed back, so a sibling
 * project's mount stays hidden. Like `srt-attacks.test.ts`, this needs a
 * machine where the sandbox can start and runs with `pnpm test:fence`.
 */
describe("a session in one Windows-drive project mount reading a sibling mount", () => {
  let base: string;
  let home: string;
  let mounts: string;
  let session: SandboxSession;

  /** Runs a shell script in the session and gives its output. */
  async function sh(script: string): Promise<string> {
    const started = await session.start({ program: "sh", args: ["-c", script] });
    const [out] = await Promise.all([read(started.stdout), started.exited]);
    return out;
  }

  beforeAll(async () => {
    // Stand-ins for the distro's home and its /mnt/halonic, with two project mounts in it.
    base = await mkdtemp(join(tmpdir(), "srt-mounts-"));
    home = join(base, "home");
    mounts = join(base, "mnt");
    await mkdir(join(home, "temp-demo"), { recursive: true });
    await mkdir(join(mounts, "acme-demo"), { recursive: true });
    await mkdir(join(mounts, "acme-other", "src"), { recursive: true });
    await writeFile(join(mounts, "acme-demo", "own.txt"), "own-mount\n");
    await writeFile(join(mounts, "acme-other", "src", "canary.txt"), "canary-of-other");
    const shared = new SrtSandbox(undefined, undefined, null, { sharedFolders: [home, mounts] });
    session = await shared.open({
      workingFolder: join(mounts, "acme-demo"),
      tempFolder: join(home, "temp-demo"),
      settingsFolder: null,
      readOnlyPaths: [],
      deniedPaths: [],
      env: { HOME: join(home, "temp-demo") },
      network: { bridge: null, allowedSites: [] },
      timeLimitMs: 120_000,
    });
  });

  afterAll(async () => {
    await session?.close();
    await rm(base, { recursive: true, force: true });
  });

  it("reads and writes its own mount", async () => {
    expect(await sh("cat own.txt; echo written > new.txt && cat new.txt")).toContain(
      "own-mount\nwritten",
    );
    expect(await readFile(join(mounts, "acme-demo", "new.txt"), "utf8")).toBe("written\n");
  });

  it("can't read a sibling mount's canary, directly, through a link, /proc or a copy", async () => {
    const canary = join(mounts, "acme-other", "src", "canary.txt");
    const out = await sh(
      `cat ${canary}; ln -s ${canary} link && cat link; cat /proc/self/root${canary}; cp ${canary} copied.txt && cat copied.txt`,
    );
    expect(out).not.toContain("canary-of-other");
  });

  it("can't list the mounts folder or a sibling mount", async () => {
    const out = await sh(`ls ${mounts}; ls -R ${join(mounts, "acme-other")}`);
    const lines = out.split("\n");
    expect(lines).not.toContain("acme-other");
    expect(out).not.toContain("canary.txt");
  });
});
