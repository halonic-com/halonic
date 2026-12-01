import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FolderDefinitionStore } from "@halonicjs/adapter-fs-node";
import { GitRunner, GitVcs } from "@halonicjs/adapter-git";
import { testGit } from "@halonicjs/adapter-git/testing";
import { workspaceModelSettings } from "@halonicjs/adapter-workspace-models";
import type { RunExecutor } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it } from "vitest";
import { startsOnRunVersion } from "./run-version-starts.ts";
import { removeTestFolder } from "./test/remove-folder.ts";
import {
  type OpenWorkspaceHistory,
  type WatchedFolder,
  WatchedVersions,
} from "./watched-versions.ts";

// Turn on history in a running app adds `.git` after the engine opened its
// watch; the next Run and routine tick read the git version (HAL-22248).

const acmeExample = fileURLToPath(new URL("../../../../examples/acme", import.meta.url));
const author = { name: "Test", email: "test@example.com" };

let folder: string;
let dir: WatchedFolder;
let versions: WatchedVersions | undefined;
const runners: GitRunner[] = [];

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "halonic-history-later-"));
  const acme = join(folder, "acme");
  await cp(acmeExample, acme, { recursive: true });
  dir = { root: acme, shown: "./acme", store: new FolderDefinitionStore(acme) };
});

afterEach(async () => {
  await versions?.close();
  versions = undefined;
  for (const runner of runners.splice(0)) await runner.close();
  await removeTestFolder(folder);
});

verifies("app.run-records-its-version", () => {
  it("reads a git version on the next Run once history is turned on after the watch opened", {
    timeout: 60_000,
  }, async () => {
    const git = await testGit();
    let historyOn = false;
    let opens = 0;
    const openHistory: OpenWorkspaceHistory = async (root) => {
      opens += 1;
      if (!historyOn) return null;
      const own = await GitRunner.create({ git });
      return { vcs: new GitVcs(root, { runner: own, author }), close: () => own.close() };
    };
    versions = await WatchedVersions.open(dir, openHistory);
    let trustChecks = 0;
    versions.checkWith({
      trust: async () => {
        trustChecks += 1;
        return null;
      },
      sandbox: async () => {},
    });
    expect(await versions.routines.runVersion()).toEqual({ reads: "saved-files" });

    // Turn on history: git init and the first version, while the watch stays open.
    const runner = await GitRunner.create({ git });
    runners.push(runner);
    const vcs = new GitVcs(dir.root, { runner, author });
    await vcs.init();
    await vcs.stage(await dir.store.list());
    const commit = await vcs.commit("First version");
    historyOn = true;

    const version = await versions.routines.runVersion();
    expect(version).toMatchObject({ reads: "live-version", commit });
    // The git version passes the same trust check as any new version.
    expect(await versions.trustedLive()).not.toBeNull();
    expect(trustChecks).toBe(1);

    // Found once, then kept: later reads don't look for history again.
    const opensAfter = opens;
    await versions.routines.runVersion();
    expect(opens).toBe(opensAfter);
  });
});

verifies("app.runs-read-latest-version", () => {
  it("has nothing live once history is turned on before a first version", {
    timeout: 60_000,
  }, async () => {
    const git = await testGit();
    let historyOn = false;
    const openHistory: OpenWorkspaceHistory = async (root) => {
      if (!historyOn) return null;
      const own = await GitRunner.create({ git });
      return { vcs: new GitVcs(root, { runner: own, author }), close: () => own.close() };
    };
    versions = await WatchedVersions.open(dir, openHistory);
    versions.checkWith({ trust: async () => null, sandbox: async () => {} });
    expect(await versions.routines.runVersion()).toEqual({ reads: "saved-files" });

    // Turn on history runs git init only: no version yet.
    const runner = await GitRunner.create({ git });
    runners.push(runner);
    await new GitVcs(dir.root, { runner, author }).init();
    historyOn = true;

    // Never the saved files in its place: Run and Run now refuse with a conflict.
    expect(await versions.routines.runVersion()).toBeNull();
  });
});

/** Sets `privacy.localOnly` in the saved workspace.yaml. */
async function saveLocalOnly(on: boolean): Promise<void> {
  const file = join(dir.root, "workspace.yaml");
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace(/localOnly: (true|false)/, `localOnly: ${on}`));
}

verifies("app.runs-read-latest-version", () => {
  it("counts Local only saved on while nothing is live, so no secret goes to a provider (HAL-22325)", {
    timeout: 60_000,
  }, async () => {
    const git = await testGit();
    let historyOn = false;
    const openHistory: OpenWorkspaceHistory = async (root) => {
      if (!historyOn) return null;
      const own = await GitRunner.create({ git });
      return { vcs: new GitVcs(root, { runner: own, author }), close: () => own.close() };
    };
    await saveLocalOnly(false);
    versions = await WatchedVersions.open(dir, openHistory);
    versions.checkWith({ trust: async () => null, sandbox: async () => {} });
    const watched = versions;
    const gate = workspaceModelSettings(() => watched.trustedLive());
    const openai = { type: "openai", model: "gpt-5", local: false, secret: "openai-key" };
    expect(await versions.trustedLive()).not.toBeNull();

    // Turn on history runs git init only: no version yet. Then Local only is saved on.
    const runner = await GitRunner.create({ git });
    runners.push(runner);
    await new GitVcs(dir.root, { runner, author }).init();
    historyOn = true;
    expect(await versions.routines.runVersion()).toBeNull();
    await saveLocalOnly(true);

    expect(await versions.trustedLive()).toBeNull();
    expect(await gate.allows("support", openai)).toBe(false);
  });

  it("refuses a chat turn once Local only is saved on after the engine started, before any provider (HAL-22558)", async () => {
    await saveLocalOnly(false);
    versions = await WatchedVersions.open(dir, async () => null);
    const watched = versions;
    let turns = 0;
    const executor = {
      id: "acme",
      chatTurn: async () => {
        turns += 1;
        return {};
      },
    } as unknown as RunExecutor;
    const refusals = {
      nothingLive: { message: "Nothing is live." },
      localOnlyChanged: { message: "Local only changed; restart to use it." },
    };
    const runs = startsOnRunVersion(
      executor,
      () => watched.routines.runVersion(),
      refusals,
      () => watched.keepsLocalOnly(),
    );
    const turn = { hubId: "lab", agentId: "support", messages: [] } as unknown as Parameters<
      RunExecutor["chatTurn"]
    >[0];
    await runs.chatTurn(turn);
    expect(turns).toBe(1);

    await saveLocalOnly(true);

    await expect(runs.chatTurn(turn)).rejects.toMatchObject({
      kind: "conflict",
      message: refusals.localOnlyChanged.message,
    });
    expect(turns).toBe(1);
  });
});

verifies("app.runs-read-latest-version", () => {
  it("refuses a chat turn once Local only is made live on, even if saved off again (HAL-22558)", {
    timeout: 60_000,
  }, async () => {
    const git = await testGit();
    const runner = await GitRunner.create({ git });
    runners.push(runner);
    const vcs = new GitVcs(dir.root, { runner, author });
    await saveLocalOnly(false);
    await vcs.init();
    await vcs.stage(await dir.store.list());
    await vcs.commit("First version");
    const openHistory: OpenWorkspaceHistory = async (root) => {
      const own = await GitRunner.create({ git });
      return { vcs: new GitVcs(root, { runner: own, author }), close: () => own.close() };
    };
    versions = await WatchedVersions.open(dir, openHistory);
    versions.checkWith({ trust: async () => null, sandbox: async () => {} });
    await versions.keepsLocalOnly();

    // Saved on, made live, then saved off again: the live version still changed it.
    await saveLocalOnly(true);
    await vcs.stage(await dir.store.list());
    await vcs.commit("Local only on");
    await saveLocalOnly(false);

    await expect(versions.keepsLocalOnly()).rejects.toMatchObject({
      refusal: { reason: "local-only-changed" },
    });
  });
});
