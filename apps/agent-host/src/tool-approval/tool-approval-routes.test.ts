import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { FileToolApprovalStore } from "@halonicjs/adapter-fs-node";
import type { ProfileFolder, ProfilePlatform } from "@halonicjs/profile";
import { toolApproval } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  type ApprovalHost,
  approvalFileIn,
  sourceFolderIn,
  startApprovalHost,
} from "./tool-approval-host.test-helper.ts";
import { hostToolApprovalRoutes } from "./tool-approval-routes.ts";

let root: string;
let workspace: string;
let approvalsRoot: string;
let host: ApprovalHost | undefined;
const logged: string[] = [];

const profileAt = (folder: string): ProfileFolder => ({
  platform: process.platform as ProfilePlatform,
  root: folder,
});

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "halonic-tool-approval-routes-")));
  workspace = join(root, "acme");
  await mkdir(workspace);
  approvalsRoot = join(root, "profile", "tool-approvals");
  logged.length = 0;
  const routes = hostToolApprovalRoutes(profileAt(join(root, "profile")), [workspace], (text) => {
    logged.push(text);
  });
  host = await startApprovalHost(routes);
});

afterEach(async () => {
  await host?.server.close();
  host = undefined;
  await rm(root, { recursive: true, force: true });
});

function ask(route: string, body: unknown) {
  if (host === undefined) throw new Error("no host");
  return host.ask(route, body);
}

const lookupIn = (location: string) => ({ location, source: "notes", name: "lookup" });

const waitingVersion = {
  fingerprint: `htl1:${"a".repeat(64)}`,
  firstSeenAt: "2026-11-30T09:00:00.000Z",
};

verifies("agent-host.tool-approval-routes", () => {
  it("keeps an approval in the CLI's files for the workspace's real path", async () => {
    const approval = toolApproval(lookupIn(workspace));
    expect(await ask("approve", { approval })).toEqual({ status: 200, body: {} });

    const cli = new FileToolApprovalStore(approvalsRoot);
    expect(await cli.get(lookupIn(workspace))).toEqual(approval);
    expect((await ask("get", lookupIn(workspace))).body).toEqual({ approval });
    expect((await ask("list", { location: workspace, source: "notes" })).body).toEqual({
      approvals: [approval],
    });
  });

  it("keys the approvals by the real path when the page names the workspace another way", async () => {
    // Built without `join`, which would normalise it back to the real path.
    const spelling = `${workspace}${sep}..${sep}acme`;
    const approval = toolApproval(lookupIn(spelling));
    expect((await ask("approve", { approval })).status).toBe(200);

    const kept = { ...approval, location: workspace };
    expect(await new FileToolApprovalStore(approvalsRoot).get(lookupIn(workspace))).toEqual(kept);
    expect((await ask("get", lookupIn(spelling))).body).toEqual({ approval: kept });
    expect((await ask("list", { location: spelling, source: "notes" })).body).toEqual({
      approvals: [kept],
    });
  });

  it("refuses a folder it doesn't serve, and makes no folder", async () => {
    const other = join(root, "globex");
    await mkdir(other);
    const answers = [
      await ask("get", lookupIn(other)),
      await ask("list", { location: other, source: "notes" }),
      await ask("approve", { approval: toolApproval(lookupIn(other)) }),
      await ask("revoke", lookupIn(other)),
      await ask("note-waiting", { ...lookupIn(other), version: waitingVersion }),
      await ask("waiting", { location: other, source: "notes" }),
      await ask("forget-waiting", { location: other, source: "notes", listedNames: [] }),
    ];

    expect(answers.map((answer) => answer.status)).toEqual([404, 404, 404, 404, 404, 404, 404]);
    expect(answers[0]?.body).toMatchObject({ error: { kind: "unknown_workspace" } });
    expect(await readdir(root)).toEqual(["acme", "globex"]);
  });

  it("works out the file from the tool's name, so a name can't reach another folder", async () => {
    const key = { location: workspace, source: "notes", name: "../../escape" };
    expect((await ask("approve", { approval: toolApproval(key) })).status).toBe(200);

    const folder = sourceFolderIn(approvalsRoot, key);
    expect(await readdir(approvalsRoot)).toEqual([folder.split(/[/\\]/u).at(-1)]);
    expect(await readdir(folder)).toEqual(
      expect.arrayContaining([approvalFileIn(approvalsRoot, key).split(/[/\\]/u).at(-1)]),
    );
    expect(await readdir(root)).toEqual(["acme", "profile"]);
  });

  it("takes no folder or file name from the page", async () => {
    const answer = await ask("get", { ...lookupIn(workspace), path: "lock" });

    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ error: { kind: "body_invalid" } });
  });

  it.skipIf(process.platform === "win32")(
    "[platform:win32] needs POSIX modes: writes private files, and revoke removes them",
    async () => {
      const key = lookupIn(workspace);
      await ask("approve", { approval: toolApproval(key) });

      expect((await stat(sourceFolderIn(approvalsRoot, key))).mode & 0o777).toBe(0o700);
      expect((await stat(approvalFileIn(approvalsRoot, key))).mode & 0o777).toBe(0o600);
      expect(await ask("revoke", key)).toEqual({ status: 200, body: {} });
      expect((await ask("get", key)).body).toEqual({ approval: null });
      expect(await readdir(sourceFolderIn(approvalsRoot, key))).not.toContain(
        approvalFileIn(approvalsRoot, key).split(/[/\\]/u).at(-1),
      );
    },
  );

  it("revokes a tool of a source with no folder without making one", async () => {
    expect(await ask("revoke", lookupIn(workspace))).toEqual({ status: 200, body: {} });

    expect(await readdir(root)).toEqual(["acme"]);
  });

  it("answers an unreadable approval with its source and tool, and no path", async () => {
    const key = lookupIn(workspace);
    await ask("approve", { approval: toolApproval(key) });
    await writeFile(approvalFileIn(approvalsRoot, key), "{", "utf8");

    const answer = await ask("get", key);

    expect(answer.status).toBe(409);
    expect(answer.body).toEqual({
      error: {
        kind: "approval_unreadable",
        message: "An approval of this source can't be read.",
        source: "notes",
        toolName: "lookup",
      },
    });
    expect(JSON.stringify(answer.body)).not.toContain(root);
    expect(logged.join("")).toContain("can't be read");
  });

  it("refuses an approval the store can't write", async () => {
    const approval = { ...toolApproval(lookupIn(workspace)), fingerprint: "sha256:abc" };

    const answer = await ask("approve", { approval });

    expect(answer.status).toBe(400);
    expect(answer.body).toEqual({
      error: {
        kind: "approval_invalid",
        message: "This approval can't be saved. The agent host's log has the detail.",
      },
    });
    // The store's message JSON-encodes the path, which doubles a Windows path's backslashes.
    expect(logged.join("")).toContain(JSON.stringify(workspace));
  });

  it("keeps no approval when the profile is inside the workspace", async () => {
    await host?.server.close();
    const inside = profileAt(join(workspace, ".halonic"));
    host = await startApprovalHost(
      hostToolApprovalRoutes(inside, [workspace], (text) => logged.push(text)),
    );

    const answer = await ask("approve", { approval: toolApproval(lookupIn(workspace)) });

    expect(answer.status).toBe(500);
    expect(answer.body).toMatchObject({ error: { kind: "approvals_failed" } });
    expect(await readdir(workspace)).toEqual([]);
    expect(logged.join("")).toContain("inside the workspace");
  });

  it("serves no route without a profile folder", () => {
    expect(hostToolApprovalRoutes(undefined, [workspace], () => undefined)).toEqual([]);
  });

  it("notes a waiting version and lists it until the tool is approved", async () => {
    const key = lookupIn(workspace);
    const version = waitingVersion;

    expect((await ask("note-waiting", { ...key, version })).body).toEqual({ versions: [version] });
    expect((await ask("waiting", { location: workspace, source: "notes" })).body).toEqual({
      tools: [{ name: "lookup", versions: [version] }],
    });
    await ask("approve", { approval: toolApproval(key) });
    expect((await ask("waiting", { location: workspace, source: "notes" })).body).toEqual({
      tools: [],
    });
    expect(await readFile(approvalFileIn(approvalsRoot, key), "utf8")).toContain('"lookup"');
  });

  it("forgets what waits except the listed names, and makes no folder for a source with none", async () => {
    const where = { location: workspace, source: "notes" };
    expect(await ask("forget-waiting", { ...where, listedNames: [] })).toEqual({
      status: 200,
      body: {},
    });
    expect(await readdir(root)).toEqual(["acme"]);

    await ask("note-waiting", { ...lookupIn(workspace), version: waitingVersion });
    await ask("note-waiting", { ...lookupIn(workspace), name: "old", version: waitingVersion });
    expect(await ask("forget-waiting", { ...where, listedNames: ["lookup"] })).toEqual({
      status: 200,
      body: {},
    });
    expect((await ask("waiting", where)).body).toEqual({
      tools: [{ name: "lookup", versions: [waitingVersion] }],
    });
  });
});
