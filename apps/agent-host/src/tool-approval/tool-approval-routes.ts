import type { ServerResponse } from "node:http";
import { FileToolApprovalStore } from "@halonicjs/adapter-fs-node";
import {
  isUnreadableToolApprovalError,
  type ToolApproval,
  type ToolApprovalStore,
} from "@halonicjs/ports";
import { type ProfileFolder, toolApprovalFolder } from "@halonicjs/profile";
import type { Schema } from "@halonicjs/schema-kit";
import { type HostRoute, sendError, sendJson } from "../server/host-server.ts";
import { readCheckedBody } from "../server/json-body.ts";
import { namedWorkspace } from "../server/named-workspace.ts";
import {
  approveBody,
  forgetWaitingBody,
  keyBody,
  noteWaitingBody,
  sourceBody,
} from "./tool-approval-schemas.ts";

/** What the tool approval routes reach. */
export interface ToolApprovalRouteDeps {
  /** The profile's approvals, the CLI's own files; `waiting` lists what waits. */
  store: ToolApprovalStore & Pick<FileToolApprovalStore, "waiting">;
  /**
   * The real path of a folder the host serves as a workspace, `undefined`
   * for any other: an approval's workspace must be one of them.
   */
  workspaceOf: (folder: string) => Promise<string | undefined>;
  /** Where the host writes what failed, for a person to read. */
  log: (text: string) => void;
}

/** The workspace a body names in its own `location`. */
const ownLocation = (body: { location: string }) => body.location;

const unnamed = "The agent host was not told to serve this workspace.";

const refused = "This approval can't be saved. The agent host's log has the detail.";

const failed = "The tool approvals couldn't be read or saved. The agent host's log has the detail.";

/**
 * The routes of the profile's tool approvals, built on the CLI's own files
 * in `<profile>/tool-approvals`; none without a profile folder.
 */
export function hostToolApprovalRoutes(
  profile: ProfileFolder | undefined,
  workspaceRoots: readonly string[],
  log: (text: string) => void,
): HostRoute[] {
  if (profile === undefined) return [];
  const store = new FileToolApprovalStore(toolApprovalFolder(profile));
  const workspaceOf = (folder: string) => namedWorkspace(workspaceRoots, folder);
  return toolApprovalRoutes({ store, workspaceOf, log });
}

/**
 * The listed tool approvals over loopback (requirement
 * `agent-host.tool-approval-routes`), so every client reads and changes them
 * through the host that runs the agents, never in files of its own:
 *
 * - `POST /v1/tool-approvals/get` with `{ location, source, name }` answers `{ approval }`, `null` when there is none;
 * - `…/list` with `{ location, source }` answers `{ approvals }`, sorted by name;
 * - `…/approve` with `{ approval }` and `…/revoke` with `{ location, source, name }` answer `{}`;
 * - `…/note-waiting` with the key and `{ version }` answers `{ versions }`, oldest first;
 * - `…/forget-waiting` with `{ location, source, listedNames }` forgets the waiting versions
 *   of the source's other tools, and answers `{}`;
 * - `…/waiting` with `{ location, source }` answers `{ tools }`: each tool that waits for a
 *   person's approval, with its versions. A client that connects late lists them here.
 *
 * The workspace is named by its path; the host keys the approvals by its real path, and a
 * folder that isn't a workspace it serves is 404 `unknown_workspace`, with nothing read or
 * written. An approval that can't be read is 409 `approval_unreadable` with the `source` and the
 * `toolName` (`null` when that can't be read either); one the store refuses to write is 400
 * `approval_invalid` and anything else is 500 `approvals_failed`, both with a fixed message and
 * the detail in the log only.
 */
export function toolApprovalRoutes(deps: ToolApprovalRouteDeps): HostRoute[] {
  const { store } = deps;
  return [
    route(
      deps,
      "/v1/tool-approvals/get",
      keyBody,
      async (body, location) => ({
        approval: await store.get({ location, source: body.source, name: body.name }),
      }),
      ownLocation,
    ),
    route(
      deps,
      "/v1/tool-approvals/list",
      sourceBody,
      async (body, location) => ({
        approvals: await store.list(location, body.source),
      }),
      ownLocation,
    ),
    approveRoute(deps),
    route(
      deps,
      "/v1/tool-approvals/revoke",
      keyBody,
      async (body, location) => {
        await store.revoke({ location, source: body.source, name: body.name });
        return {};
      },
      ownLocation,
    ),
    route(
      deps,
      "/v1/tool-approvals/note-waiting",
      noteWaitingBody,
      async (body, location) => ({
        versions: await store.noteWaiting(
          { location, source: body.source, name: body.name },
          body.version,
        ),
      }),
      ownLocation,
    ),
    route(
      deps,
      "/v1/tool-approvals/forget-waiting",
      forgetWaitingBody,
      async (body, location) => {
        await store.forgetWaitingExcept(location, body.source, body.listedNames);
        return {};
      },
      ownLocation,
    ),
    route(
      deps,
      "/v1/tool-approvals/waiting",
      sourceBody,
      async (body, location) => ({
        tools: await store.waiting(location, body.source),
      }),
      ownLocation,
    ),
  ];
}

/**
 * The approve route: the approval names its own workspace, and the host keys
 * it by that workspace's real path, never the spelling the page sent.
 */
function approveRoute(deps: ToolApprovalRouteDeps): HostRoute {
  return route(
    deps,
    "/v1/tool-approvals/approve",
    approveBody,
    async (body, location) => {
      await deps.store.approve({ ...(body.approval as unknown as ToolApproval), location });
      return {};
    },
    (body) => body.approval.location,
  );
}

/**
 * One `POST` route: reads and checks the body, finds the workspace it names
 * among those the host serves, and answers what `work` gives back.
 */
function route<T>(
  deps: ToolApprovalRouteDeps,
  path: string,
  schema: Schema<T>,
  work: (body: T, location: string) => Promise<unknown>,
  locationOf: (body: T) => string,
): HostRoute {
  return {
    method: "POST",
    path,
    handle: async (request, response) => {
      const body = await readCheckedBody(request, response, schema);
      if (body === undefined) return;
      const location = await deps.workspaceOf(locationOf(body));
      if (location === undefined) return sendError(response, 404, "unknown_workspace", unnamed);
      try {
        sendJson(response, 200, await work(body, location));
      } catch (error) {
        sendFailure(deps, path, response, error);
      }
    },
  };
}

/** Answers a failed call in the host's error shape, keeping paths and detail out of the answer. */
function sendFailure(
  deps: ToolApprovalRouteDeps,
  path: string,
  response: ServerResponse,
  error: unknown,
): void {
  if (isUnreadableToolApprovalError(error)) {
    deps.log(`${path}: ${error.message}\n`);
    sendJson(response, 409, {
      error: {
        kind: "approval_unreadable",
        message: "An approval of this source can't be read.",
        source: error.source,
        toolName: error.toolName,
      },
    });
    return;
  }
  if (error instanceof RangeError) {
    // The store's message names the workspace's real path, so it goes to the log only.
    deps.log(`${path} refused: ${error.message}\n`);
    sendError(response, 400, "approval_invalid", refused);
    return;
  }
  deps.log(`${path} failed: ${error instanceof Error ? error.message : String(error)}\n`);
  sendError(response, 500, "approvals_failed", failed);
}
