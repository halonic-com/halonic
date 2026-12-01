// Where the agent host sees the open workspace (HAL-22663). A host in Halonic's WSL distro sees a
// Windows-drive folder only at the `/mnt/halonic/<name>` the shell mounted it at (HAL-22662), so
// every workspace route gets that path, never the Windows location the page reads.

import { AgentHostChat, type AgentHostTransport } from "@halonicjs/adapter-agent-host-client";
import type { ChatRequest, ChatResponse, FolderReader, TrustGrant } from "@halonicjs/ports";
import type { TauriIpc } from "@halonicjs/studio-services";

/**
 * The host's path of the open workspace at `location`, or `null` when the host sees the page's own
 * location (it runs beside the shell).
 */
export type HostLocationOf = (location: string) => Promise<string | null>;

/** The open workspace as the agent host sees it. */
export interface HostWorkspace {
  /** The folder the host knows the workspace by: its `workspaceRoot`. */
  readonly root: string;
  /** Each agent's working folder, a workspace path, as the host sees it. */
  workingFolders(relative: readonly string[]): Promise<string[]>;
  /** The grant the host checks: the saved one, naming the folder the host knows. */
  grantOf(grant: TrustGrant): TrustGrant;
}

/**
 * Asks the shell's `agent_host_workspace_location` where the host sees the folder. It mounts and
 * starts nothing.
 *
 * @throws Error when the shell refuses or answers neither a path nor `null`
 */
export function shellHostLocation(ipc: TauriIpc): HostLocationOf {
  return async (location) => {
    const answer = await ipc.invoke("agent_host_workspace_location", { folder: location });
    if (answer === null || typeof answer === "string") return answer;
    throw new Error("the shell's agent_host_workspace_location answered something else");
  };
}

/**
 * The open workspace as the agent host sees it. With the host beside the shell, the folder's own
 * location, and each agent's folder as the shell resolves it. With a host path, that path, and each
 * agent's folder joined with `/` under it, never the Windows location of the agent's folder.
 *
 * @throws Error when the workspace folder has no location
 *
 * @example
 * const host = await hostWorkspace(folder, shellHostLocation(ipc));
 * await transport.request(route, { workspaceRoot: host.root });
 */
export async function hostWorkspace(
  folder: Pick<FolderReader, "locationOf">,
  hostLocationOf: HostLocationOf,
): Promise<HostWorkspace> {
  const location = await folder.locationOf();
  if (location === null) throw new Error("the workspace folder has no location");
  const hostLocation = await hostLocationOf(location);
  if (hostLocation === null) {
    return {
      root: location,
      workingFolders: (relative) => resolveWorkingFolders(folder, location, relative),
      grantOf: (grant) => grant,
    };
  }
  return {
    root: hostLocation,
    workingFolders: async (relative) => relative.map((each) => joinedUnder(hostLocation, each)),
    grantOf: (grant) => ({ ...grant, location: hostLocation }),
  };
}

/**
 * A model call through the agent host for the open workspace at `location`, under the folder the
 * host knows it by.
 */
export function hostWorkspaceChat(
  transport: AgentHostTransport,
  hostLocationOf: HostLocationOf,
  location: string,
): (provider: string, request: ChatRequest) => Promise<ChatResponse> {
  return async (provider, request) => {
    const root = await hostRootOf(hostLocationOf, location);
    return await new AgentHostChat(transport, root).chat(provider, request);
  };
}

/**
 * The folder the agent host knows the workspace at `location` by: its host path, or `location`
 * itself when the host runs beside the shell. The host keeps tool approvals under it too, and
 * answers `unknown_workspace` for any folder it doesn't serve.
 */
export async function hostRootOf(
  hostLocationOf: HostLocationOf,
  location: string,
): Promise<string> {
  return (await hostLocationOf(location)) ?? location;
}

/**
 * Each agent's folder as the shell resolves it, or under the real workspace path while it doesn't
 * exist yet. Shared by the review of listed tools and the runs, so both refuse a program that
 * starts from an agent's folder.
 */
export async function resolveWorkingFolders(
  folder: Pick<FolderReader, "locationOf">,
  root: string,
  relative: readonly string[],
): Promise<string[]> {
  return await Promise.all(
    relative.map(async (each) => (await folder.locationOf(each)) ?? joinedUnder(root, each)),
  );
}

/** `relative`, a workspace path, under `root`, with the separator `root` uses. */
export function joinedUnder(root: string, relative: string): string {
  const separator = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return [root, ...relative.split("/")].join(separator);
}
