import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Sandbox } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { hostSandboxChoice } from "./choice-host.ts";

/** A sandbox whose own check passes and whose sessions never open. */
const workingSandbox: Pick<Sandbox, "check" | "open"> = {
  check: async () => ({ ok: true, reason: null, missing: [] }),
  open: async () => {
    throw new Error("the session can't open here");
  },
};

const profiles: string[] = [];

async function profile(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "choice-host-"));
  profiles.push(folder);
  return folder;
}

afterEach(async () => {
  await Promise.all(profiles.splice(0).map((folder) => rm(folder, { recursive: true })));
});

verifies("agent-host.sandbox-choice-routes", () => {
  it("runs srt's canary, so a session that can't open fails the check and is never in use", async () => {
    const choice = hostSandboxChoice(
      { id: "srt", sandbox: workingSandbox },
      await profile(),
      "linux",
    );
    const answer = await choice.start();
    expect(answer.active).toBeNull();
    expect(answer.setting).toBeNull();
    expect(answer.backends).toMatchObject([
      { id: "srt", offered: true, state: "check-failed", reason: "did-not-start" },
    ]);
  });

  it("names the backend the launcher says it runs and gives native Windows srt its limits", async () => {
    const wsl = hostSandboxChoice(
      { id: "srt-wsl", sandbox: workingSandbox },
      await profile(),
      "linux",
    );
    expect((await wsl.start()).backends[0]).toMatchObject({
      id: "srt-wsl",
      limits: ["project-folder-writable"],
    });
    const native = hostSandboxChoice(
      { id: "srt", sandbox: workingSandbox },
      await profile(),
      "win32",
    );
    expect((await native.start()).backends[0]?.limits).toEqual([
      "project-folder-writable",
      "name-lookups-leave",
      "reads-open-by-default",
      "wsl-service-reachable",
      "schannel-tls-fails",
    ]);
  });
});
