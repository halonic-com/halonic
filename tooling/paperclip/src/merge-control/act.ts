import { commentMarker, labelNoopKey } from "./context.ts";
import type { MergeAction } from "./state.ts";
import {
  type QueueWrite,
  type QueueWriteClient,
  WriteFailed,
  WriteRefused,
} from "./write-client.ts";

/**
 * Carries a pass's actions out, one at a time, in the order `decide` gave
 * them, and records each result. Only `act` mode writes: in `shadow` the
 * caller passes no client at all, so not even the token is asked for. A
 * failed write is recorded and the next action still runs; a dequeue whose
 * write failed doesn't post its comment. Once GitHub's limit refuses a write,
 * the actions after it aren't sent: each is recorded as failed with `limit`.
 */

/** Off: no pass. Shadow: decide, write nothing. Act: decide and write. */
export type MergeControlMode = "off" | "shadow" | "act";

/** What happened to one action. */
export interface ActResult {
  /** `<kind> #<number>` or `<kind> run <id>`, for the log. */
  readonly action: string;
  readonly outcome: "sent" | "shadow" | "failed" | "not-yet";
  /** The write client's error, for `failed`. */
  readonly error?: string;
  /** Set when GitHub's limit stopped this action: when GitHub allows the next write, if it said. */
  readonly limit?: { readonly notBefore: string | undefined };
  /** For `failed`: the action's writes that went out before the failure, such as a reopen's close. */
  readonly sent?: readonly QueueWrite["kind"][];
  /** For `failed`: GitHub refused the write itself (`WriteFailed.lasting`), so sending it again can't help. */
  readonly lasting?: boolean;
}

/**
 * A comment's body with its key's hidden marker, so a pass whose state save
 * was lost sees the comment went out (`postedOnPull`).
 */
function marked(body: string, key: string): string {
  return `${body}\n\n${commentMarker(key)}`;
}

/** The writes one action needs, in order; none for the kinds no client sends yet. */
export function writesOf(action: MergeAction, repo: string): QueueWrite[] {
  switch (action.kind) {
    case "enqueue":
      return [{ kind: "enqueue", pullId: action.pullId, head: action.head, jump: action.jump }];
    case "dequeue":
      return [
        { kind: "dequeue", pullId: action.pullId },
        ...(action.comment === ""
          ? []
          : [{ kind: "comment" as const, repo, number: action.number, body: action.comment }]),
      ];
    case "add-label":
      return [
        { kind: "add-label", repo, number: action.number, label: action.label },
        { kind: "comment", repo, number: action.number, body: action.comment },
      ];
    case "rerun":
    case "rerun-failed-jobs":
    case "cancel-run":
      return [{ kind: action.kind, repo, runId: action.runId }];
    case "comment":
      return [
        { kind: "comment", repo, number: action.number, body: marked(action.body, action.key) },
      ];
    case "reopen":
      return [
        ...(action.comment === ""
          ? []
          : [
              {
                kind: "comment" as const,
                repo,
                number: action.number,
                body: marked(action.comment, labelNoopKey(action.number, action.head)),
              },
            ]),
        ...(action.closed ? [] : [{ kind: "close" as const, pullId: action.pullId }]),
        { kind: "reopen", pullId: action.pullId },
      ];
    // The branch credential and the wake path come in later pull requests (ADR).
    case "update-branch":
    case "wake":
      return [];
  }
}

/** A short name for an action, without any text it carries. */
export function actionName(action: MergeAction): string {
  switch (action.kind) {
    case "enqueue":
      return `enqueue${action.jump ? " (jump)" : ""} #${action.number}`;
    case "dequeue":
    case "update-branch":
    case "comment":
    case "reopen":
    case "add-label":
      return `${action.kind} #${action.number}`;
    case "rerun":
    case "rerun-failed-jobs":
    case "cancel-run":
      return `${action.kind} run ${action.runId}`;
    case "wake":
      return `wake ${action.agent} on ${action.task}`;
  }
}

/** Sends one write; a reopen is tried twice, as a failed one leaves the pull request closed. */
async function sendOf(client: QueueWriteClient, write: QueueWrite): Promise<void> {
  try {
    await client.send(write);
  } catch (error) {
    // A second try right after GitHub's limit refused the first would only be refused too.
    if (write.kind !== "reopen" || error instanceof WriteRefused) {
      throw error;
    }
    await client.send(write);
  }
}

/**
 * Runs `actions` on `repo`. Without a client (shadow mode) every action is
 * recorded as `shadow` and nothing is sent.
 */
export async function act(
  actions: readonly MergeAction[],
  options: { readonly repo: string; readonly client: QueueWriteClient | undefined },
): Promise<ActResult[]> {
  const results: ActResult[] = [];
  let limited: WriteRefused | undefined;
  for (const action of actions) {
    const name = actionName(action);
    const writes = writesOf(action, options.repo);
    if (writes.length === 0) {
      results.push({ action: name, outcome: "not-yet" });
      continue;
    }
    if (options.client === undefined) {
      results.push({ action: name, outcome: "shadow" });
      continue;
    }
    if (limited !== undefined) {
      const limit = { notBefore: limited.notBefore };
      results.push({ action: name, outcome: "failed", error: "not sent: GitHub's limit", limit });
      continue;
    }
    const result = await sendAll(options.client, name, writes);
    results.push(result.result);
    limited = result.limited;
  }
  return results;
}

/** Sends one action's writes in order; the first failure ends it, and GitHub's limit is passed on. */
async function sendAll(
  client: QueueWriteClient,
  name: string,
  writes: readonly QueueWrite[],
): Promise<{ readonly result: ActResult; readonly limited?: WriteRefused }> {
  const sent: QueueWrite["kind"][] = [];
  try {
    for (const write of writes) {
      await sendOf(client, write);
      sent.push(write.kind);
    }
    return { result: { action: name, outcome: "sent" } };
  } catch (error) {
    const message = (error as Error).message;
    if (!(error instanceof WriteRefused)) {
      const lasting = error instanceof WriteFailed && error.lasting;
      return { result: { action: name, outcome: "failed", error: message, sent, lasting } };
    }
    const limit = { notBefore: error.notBefore };
    return {
      result: { action: name, outcome: "failed", error: message, limit, sent },
      limited: error,
    };
  }
}
