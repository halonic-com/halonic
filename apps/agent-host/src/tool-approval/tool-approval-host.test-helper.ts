// A host serving only the tool approval routes, and a client transport that
// reaches it as the shell does: by route name, with the launch token.

import { createHash } from "node:crypto";
import { join } from "node:path";
import type {
  AgentHostAnswer,
  AgentHostRequestRoute,
  AgentHostTransport,
} from "@halonicjs/adapter-agent-host-client";
import type { ToolApprovalKey } from "@halonicjs/ports";
import { type HostRoute, type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";

/** A running host and how a client reaches it. */
export interface ApprovalHost {
  readonly server: HostServer;
  readonly transport: AgentHostTransport;
  /** Calls a route by the last part of its path, such as `approve`, and answers its status and body. */
  ask(route: string, body: unknown): Promise<AgentHostAnswer>;
}

/** Serves `routes` on loopback with a fresh token. Close `server` when done. */
export async function startApprovalHost(routes: readonly HostRoute[]): Promise<ApprovalHost> {
  const token = randomLaunchToken();
  const server = await startHostServer(token, routes);
  const post = async (path: string, body: unknown): Promise<AgentHostAnswer> => {
    const response = await fetch(`${server.url}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const transport: AgentHostTransport = {
    request: (route: AgentHostRequestRoute, body?: unknown) =>
      post(route.split(" ")[1] ?? "", body),
    stream: () => Promise.reject(new Error("the tool approval routes have no stream")),
  };
  return { server, transport, ask: (route, body) => post(`/v1/tool-approvals/${route}`, body) };
}

/** The SHA-256 of `text` as UTF-16, in hex, as `FileToolApprovalStore` names its folders and files. */
function hash(text: string): string {
  return createHash("sha256").update(text, "utf16le").digest("hex");
}

/** The folder `FileToolApprovalStore` in `root` keeps one source's files in. */
export function sourceFolderIn(root: string, key: Omit<ToolApprovalKey, "name">): string {
  return join(root, hash(JSON.stringify([key.location, key.source])));
}

/** The file `FileToolApprovalStore` in `root` keeps the approval for `key` in. */
export function approvalFileIn(root: string, key: ToolApprovalKey): string {
  return join(sourceFolderIn(root, key), `${hash(key.name)}.json`);
}
