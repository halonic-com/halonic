import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentHostToolApprovalStore } from "@halonicjs/adapter-agent-host-client";
import { FileToolApprovalStore } from "@halonicjs/adapter-fs-node";
import {
  toolApproval,
  toolApprovalStoreContract,
  waitingVersion,
} from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterAll, afterEach, expect, it } from "vitest";
import type { HostServer } from "../server/host-server.ts";
import { namedWorkspace } from "../server/named-workspace.ts";
import { approvalFileIn, startApprovalHost } from "./tool-approval-host.test-helper.ts";
import { toolApprovalRoutes } from "./tool-approval-routes.ts";

const folders: string[] = [];
const servers: HostServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

afterAll(async () => {
  await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
});

async function tempFolder(): Promise<string> {
  const folder = await realpath(await mkdtemp(join(tmpdir(), "halonic-tool-approval-service-")));
  folders.push(folder);
  return folder;
}

// The contract's keys name made-up workspaces such as "/workspaces/acme", so
// this host serves every folder; the routes' own tests prove the workspace check.
toolApprovalStoreContract("agent host", async () => {
  const root = join(await tempFolder(), "tool-approvals");
  const routes = toolApprovalRoutes({
    store: new FileToolApprovalStore(root),
    workspaceOf: async (folder) => folder,
    log: () => undefined,
  });
  const host = await startApprovalHost(routes);
  servers.push(host.server);
  return {
    store: new AgentHostToolApprovalStore(host.transport),
    // Cut the file in half, as a crash or a full disk would.
    damage: async (key) => {
      const file = approvalFileIn(root, key);
      const text = await readFile(file, "utf8");
      await writeFile(file, text.slice(0, text.length / 2), "utf8");
    },
  };
});

verifies("agent-host.tool-approval-routes", () => {
  it("lets a client that connects after a tool started waiting list it and approve it", async () => {
    const root = await tempFolder();
    const workspace = join(root, "acme");
    await mkdir(workspace);
    const routes = toolApprovalRoutes({
      store: new FileToolApprovalStore(join(root, "profile", "tool-approvals")),
      workspaceOf: (folder) => namedWorkspace([workspace], folder),
      log: () => undefined,
    });
    const host = await startApprovalHost(routes);
    servers.push(host.server);
    const key = { location: workspace, source: "notes", name: "lookup" };

    // A run notes the tool waiting through the client it was started with.
    await new AgentHostToolApprovalStore(host.transport).noteWaiting(key, waitingVersion(1));

    // Another client starts later: nothing was sent to it, yet it shows the tool and answers.
    const late = new AgentHostToolApprovalStore(host.transport);
    expect(await late.waiting(workspace, "notes")).toEqual([
      { name: "lookup", versions: [waitingVersion(1)] },
    ]);
    // No answer is no: until a person approves it, the tool has no approval and stays off.
    expect(await late.get(key)).toBeNull();
    const approval = { ...toolApproval(key), fingerprint: waitingVersion(1).fingerprint };
    await late.approve(approval);

    expect(await late.waiting(workspace, "notes")).toEqual([]);
    expect(await late.get(key)).toEqual(approval);
  });
});
