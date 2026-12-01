import { encodeFrame, type Frame, FrameKind } from "./frame-codec.ts";
import { type HostConnection, hostConnectionId } from "./frame-stream.ts";
import type { FrameSink } from "./framed-connection.ts";

/** The one notice Studio's shell sends unasked: the person opened a folder. */
export interface OpenWorkspaceNotice {
  op: "open_workspace";
  folder: string;
}

/**
 * The shell's notice that the person closed a folder it named with an
 * {@link OpenWorkspaceNotice}. The shell waits for `noticed` before it takes
 * the folder away (for the WSL host, unmounts it), so the host stops serving
 * it first.
 */
export interface CloseWorkspaceNotice {
  op: "close_workspace";
  folder: string;
}

/**
 * The host's answer to an {@link OpenWorkspaceNotice} or a
 * {@link CloseWorkspaceNotice}, sent once it has handled the folder: the
 * shell waits for it before its next request, or before it takes a closed
 * folder away. It names the folder as the notice did, and nothing else.
 */
export interface NoticedAnswer {
  op: "noticed";
  folder: string;
}

/**
 * The shell's notice of the desktop's confirmer key, a raw Ed25519 public key
 * as base64url, which the approval desk then checks signed answers against
 * (requirement `agent-host.approval-desk-gate`). Only this channel takes it.
 */
export interface ConfirmerKeyNotice {
  op: "confirmer_key";
  publicKey: string;
}

/**
 * What became of a {@link ConfirmerKeyNotice}: kept, refused because a key is
 * already kept (the first wins), or refused because it isn't a key or failed.
 */
export type ConfirmerKeyResult = "registered" | "taken" | "refused";

/** The host's answer to a {@link ConfirmerKeyNotice}. */
export interface ConfirmerKeyAnswer {
  op: "confirmer_key";
  result: ConfirmerKeyResult;
}

/**
 * The host's connection id 0 to Studio's shell, which carries two things
 * (requirement `agent-host.opened-workspaces`):
 *
 * - the host's secret requests and the shell's answers, which go to
 *   `secrets` unchanged (requirement `agent-host.keychain-secrets`);
 * - the shell's {@link OpenWorkspaceNotice}s and {@link CloseWorkspaceNotice}s,
 *   which go to `openWorkspace` and `closeWorkspace`, each answered with a
 *   {@link NoticedAnswer} once it is handled (a close once its connectors
 *   have closed).
 *
 * A notice has exactly the fields `op` and `folder`, and an answer never
 * has `op`, so the two can't be taken for each other. Anything that isn't a
 * notice goes to `secrets`, which stops the host on what isn't an answer to
 * its waiting request, as before. The answer has `op` too, but it goes from
 * the host to the shell, where a secret request is never `noticed`. Only the
 * shell writes on this channel: the relay never gives id 0 to a page's
 * connection.
 */
export class ShellChannel implements HostConnection {
  readonly #secrets: HostConnection;
  readonly #openWorkspace: (folder: string) => void;
  readonly #closeWorkspace: (folder: string) => Promise<void>;
  readonly #registerConfirmerKey: ((publicKey: string) => Promise<ConfirmerKeyResult>) | undefined;
  #sink: FrameSink | undefined;

  /**
   * @param openWorkspace - takes each folder the shell names; it reports its own refusals
   * @param closeWorkspace - stops serving a folder the shell closed and closes its connectors;
   *   it reports its own failures, so it never rejects
   * @param registerConfirmerKey - keeps the desktop's confirmer key; without it every key is refused
   */
  constructor(
    secrets: HostConnection,
    openWorkspace: (folder: string) => void,
    closeWorkspace: (folder: string) => Promise<void>,
    registerConfirmerKey?: (publicKey: string) => Promise<ConfirmerKeyResult>,
  ) {
    this.#secrets = secrets;
    this.#openWorkspace = openWorkspace;
    this.#closeWorkspace = closeWorkspace;
    this.#registerConfirmerKey = registerConfirmerKey;
  }

  open(sink: FrameSink): void {
    this.#sink = sink;
    this.#secrets.open(sink);
  }

  receive(frame: Frame): void {
    const keyNotice = confirmerKeyNoticeOf(frame);
    if (keyNotice !== undefined) {
      void this.#confirmerKey(keyNotice.publicKey);
      return;
    }
    const notice = workspaceNoticeOf(frame);
    if (notice === undefined) {
      this.#secrets.receive(frame);
      return;
    }
    if (notice.op === "close_workspace") {
      void this.#close(notice.folder);
      return;
    }
    this.#openWorkspace(notice.folder);
    // The folder is added before the shell hears back, so its next request finds it.
    this.#answer({ op: "noticed", folder: notice.folder });
  }

  close(reason: Error): void {
    this.#secrets.close(reason);
  }

  async #close(folder: string): Promise<void> {
    // Answered only once the folder's connectors have closed, so none still works in it
    // when the shell takes it away.
    try {
      await this.#closeWorkspace(folder);
    } finally {
      this.#answer({ op: "noticed", folder });
    }
  }

  async #confirmerKey(publicKey: string): Promise<void> {
    // The register function reports its own failures; any of them is a refusal here.
    const result =
      this.#registerConfirmerKey === undefined
        ? "refused"
        : await this.#registerConfirmerKey(publicKey).catch((): ConfirmerKeyResult => "refused");
    this.#answer({ op: "confirmer_key", result });
  }

  #answer(answer: NoticedAnswer | ConfirmerKeyAnswer): void {
    this.#sink?.send(
      encodeFrame(hostConnectionId, FrameKind.data, Buffer.from(JSON.stringify(answer), "utf8")),
    );
  }
}

/** The confirmer key notice `frame` holds, or `undefined` when it holds anything else. */
export function confirmerKeyNoticeOf(frame: Frame): ConfirmerKeyNotice | undefined {
  const value = jsonObjectOf(frame);
  if (value === undefined) return undefined;
  if (Object.keys(value).sort().join(",") !== "op,publicKey") return undefined;
  const { op, publicKey } = value;
  if (op !== "confirmer_key" || typeof publicKey !== "string" || publicKey === "") return undefined;
  return { op, publicKey };
}

/** The open or close notice `frame` holds, or `undefined` when it holds anything else. */
export function workspaceNoticeOf(
  frame: Frame,
): OpenWorkspaceNotice | CloseWorkspaceNotice | undefined {
  const value = jsonObjectOf(frame);
  if (value === undefined) return undefined;
  const fields = Object.keys(value).sort();
  if (fields.length !== 2 || fields[0] !== "folder" || fields[1] !== "op") return undefined;
  const { op, folder } = value;
  if (op !== "open_workspace" && op !== "close_workspace") return undefined;
  if (typeof folder !== "string" || folder === "") return undefined;
  return { op, folder };
}

/** The JSON object a data frame holds, or `undefined` for anything else. */
function jsonObjectOf(frame: Frame): Record<string, unknown> | undefined {
  if (frame.kind !== FrameKind.data) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(frame.bytes.toString("utf8"));
  } catch {
    // Not JSON, so not a notice: the secrets channel decides what it is.
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}
