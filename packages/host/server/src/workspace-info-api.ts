import type { NoticeFacts } from "./notice-runs.ts";
import type { WaitFacts } from "./wait-context.ts";

/** What the host knows about the workspace the server shows. It holds absolute paths, so it never goes to a caller as it is. */
export interface WorkspaceFacts {
  /** The workspace's name, from `workspace.yaml`, or the folder's own name when it has none. */
  readonly name: string;
  /** Whether this is the sample workspace. */
  readonly sample: boolean;
  /** The workspace's folder, as an absolute path. */
  readonly folder: string;
  /** The home folder of the account the server runs as, or `null` when the host has none. */
  readonly home: string | null;
}

/** Which workspace the server shows. Read-only. */
export interface WorkspaceInfo {
  describe(): Promise<WorkspaceFacts>;
  /**
   * By id, each agent's name as its file says, for `GET /api/waiting-runs`. Read at every request
   * that lists a waiting run. Without it, or when it fails, the list names no agent and a caller shows the ids.
   */
  agentNames?(): Promise<ReadonlyMap<string, string>>;
  /** The workflows and test models for the waiting list's `context`; without it there is none. */
  waitFacts?(): Promise<WaitFacts>;
  /** The names and budget for `GET /api/notice-runs`; without it that list names nothing. */
  noticeFacts?(): Promise<NoticeFacts>;
  /**
   * How many proposals in the workspace are still open, for `GET /api/waiting-runs`. Read at every
   * request for that list. Without it, or when it fails, the list has no `openProposals`.
   */
  openProposalCount?(): Promise<number>;
}
