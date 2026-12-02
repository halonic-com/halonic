import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import { act, writesOf } from "./act.ts";
import { labelNoopCheck } from "./checks.ts";
import { commentMarker, labelNoopKey } from "./context.ts";
import {
  actionsOf,
  ago,
  check,
  greenChecks,
  headOf,
  logText,
  pass,
  pull,
  said,
  snapshot,
  stateWith,
  testSettings,
} from "./merge-control.test-helper.ts";
import { droppedReopens, keepSent } from "./retry.ts";
import type { GatePull } from "./snapshot.ts";
import type { MergeAction, MergeSettings } from "./state.ts";
import type { QueueWrite, QueueWriteClient } from "./write-client.ts";
import { queueWriteClient, WriteRefused } from "./write-client.ts";

/** Merge control's own GitHub writes after a lost state save (HAL-18132 item 7). */

const repo = "halonic-com/halonic";
const queueLogin = "queue-bot";
const settings: MergeSettings = { ...testSettings, queueLogin };
const noteKey = `waiting-approval#1@${headOf(1)}`;

/** A clean, green pull request waiting only for an approval: the waiting-approval note's case. */
function waiting(texts = [said("Mateo: ready for review")]): GatePull {
  return pull(1, { texts });
}

/** An approved pull request whose head shows a label run after its green `ci-ok`. */
function noop(changes: Partial<GatePull> = {}): GatePull {
  return pull(1, {
    checks: [...greenChecks(), check(labelNoopCheck, "CI", { runCreatedAt: ago(20) })],
    ...changes,
  });
}

type Reopen = Extract<MergeAction, { kind: "reopen" }>;

function reopenOf(changes: Partial<Reopen> = {}): Reopen {
  return {
    kind: "reopen",
    number: 1,
    pullId: "PR_1",
    head: headOf(1),
    comment: "label-noop",
    closed: false,
    ...changes,
  };
}

/**
 * The real queue client, with GitHub answering `status` and `body` to every
 * write `fails` picks (all by default) and the rest going through.
 */
function answering(
  status: number,
  body: unknown,
  fails: (kind: QueueWrite["kind"]) => boolean = () => true,
): QueueWriteClient {
  const real = queueWriteClient({
    fetch: async () => ({ ok: status < 300, status, json: async () => body }),
    token: async () => "ghs_test",
    repos: [repo],
  });
  return { send: async (write) => (fails(write.kind) ? real.send(write) : undefined) };
}

verifies("paperclip.merge-control-github-writes-once", () => {
  test("a comment's write ends with its key's marker", () => {
    const [note] = actionsOf(
      pass(snapshot({ pulls: [waiting()] }), stateWith(), settings),
      "comment",
    );
    expect(note?.key).toBe(noteKey);
    const [write] = note === undefined ? [] : writesOf(note, repo);
    expect(write?.kind === "comment" && write.body.endsWith(commentMarker(noteKey))).toBe(true);
  });

  test("after a lost state save, the marker by the queue login stops a second comment", () => {
    const posted = said(`the note\n\n${commentMarker(noteKey)}`, 5, { by: queueLogin });
    const decision = pass(
      snapshot({ pulls: [waiting([said("Mateo: ready for review"), posted])] }),
      stateWith(),
      settings,
    );
    expect(actionsOf(decision, "comment")).toEqual([]);
    expect(decision.state.noted["waiting-approval#1"]).toBe(headOf(1));
  });

  test("a marker by anyone else, or with no queue login set, counts for nothing", () => {
    const forged = said(`hush\n\n${commentMarker(noteKey)}`, 5, { by: "someone" });
    const byQueue = said(`the note\n\n${commentMarker(noteKey)}`, 5, { by: queueLogin });
    const forgedPass = pass(snapshot({ pulls: [waiting([forged])] }), stateWith(), settings);
    expect(actionsOf(forgedPass, "comment")).toHaveLength(1);
    const unset = pass(snapshot({ pulls: [waiting([byQueue])] }), stateWith(), testSettings);
    expect(actionsOf(unset, "comment")).toHaveLength(1);
  });

  test("a label-noop reopen whose comment is posted still closes and reopens, without it", () => {
    const marker = commentMarker(labelNoopKey(1, headOf(1)));
    const posted = said(`reopening\n\n${marker}`, 5, { by: queueLogin });
    const fresh = actionsOf(pass(snapshot({ pulls: [noop()] }), stateWith(), settings), "reopen");
    expect(fresh.map((each) => each.comment === "")).toEqual([false]);
    const again = actionsOf(
      pass(
        snapshot({ pulls: [noop({ texts: [...noop().texts, posted] })] }),
        stateWith(),
        settings,
      ),
      "reopen",
    );
    expect(again.map((each) => writesOf(each, repo).map((write) => write.kind))).toEqual([
      ["close", "reopen"],
    ]);
  });

  test("the label-noop reopen's comment write ends with its key's marker", () => {
    const [comment] = writesOf(reopenOf(), repo);
    const marker = commentMarker(labelNoopKey(1, headOf(1)));
    expect(comment?.kind === "comment" && comment.body.endsWith(marker)).toBe(true);
  });

  test("a close that went out with its reopen refused keeps the reopen due, and only it is sent", async () => {
    const first = pass(snapshot({ pulls: [noop()] }), stateWith(), settings);
    const send = vi.fn(async (write: QueueWrite) => {
      if (write.kind === "reopen") {
        throw new WriteRefused("GitHub's limit", undefined);
      }
    });
    const results = await act(first.actions, { repo, client: { send } });
    const saved = keepSent(stateWith(), first.state, first.actions, results);
    expect(saved.reopenDue["1"]).toMatchObject({ pullId: "PR_1", head: headOf(1) });

    const next = pass(snapshot({ pulls: [] }), saved, settings);
    const [due] = actionsOf(next, "reopen");
    expect(due && writesOf(due, repo).map((write) => write.kind)).toEqual(["reopen"]);
    expect(logText(next)).toContain("reopenDue=#1");
    const sent = await act(next.actions, { repo, client: { send: vi.fn(async () => {}) } });
    expect(keepSent(saved, next.state, next.actions, sent).reopenDue).toEqual({});
  });

  test("a due reopen that fails again stays due; one that fails before its close is decided again", () => {
    const due = { "1": { pullId: "PR_1", head: headOf(1), at: ago(5) } };
    const failed = [{ action: "reopen #1", outcome: "failed" as const, sent: [] }];
    const retried = reopenOf({ comment: "", closed: true });
    expect(
      keepSent(stateWith({ reopenDue: due }), stateWith(), [retried], failed).reopenDue,
    ).toEqual(due);
    const decided = stateWith({ labelNoopReopened: { "1": [{ head: headOf(1), at: ago(0) }] } });
    const early = keepSent(
      stateWith(),
      decided,
      [reopenOf()],
      [{ action: "reopen #1", outcome: "failed", sent: ["comment"] }],
    );
    expect(early.labelNoopReopened).toEqual({});
    expect(early.reopenDue).toEqual({});
  });

  test("a due reopen is dropped once the pull request is open, or logged after 2 days closed", () => {
    const open = pass(
      snapshot({ pulls: [pull(1)] }),
      stateWith({ reopenDue: { "1": { pullId: "PR_1", head: headOf(1), at: ago(5) } } }),
      settings,
    );
    expect(actionsOf(open, "reopen")).toEqual([]);
    expect(open.state.reopenDue).toEqual({});
    const old = pass(
      snapshot({ pulls: [] }),
      stateWith({ reopenDue: { "1": { pullId: "PR_1", head: headOf(1), at: ago(3 * 24 * 60) } } }),
      settings,
    );
    expect(actionsOf(old, "reopen")).toEqual([]);
    expect(logText(old)).toContain("REOPEN_DUE_EXPIRED #1");
  });
  test("a due reopen GitHub refuses itself is dropped and logged; a 5xx, a 401 or a GraphQL server error keeps it due", async () => {
    const due = { "1": { pullId: "PR_1", head: headOf(1), at: ago(5) } };
    const before = stateWith({ reopenDue: due });
    const next = pass(snapshot({ pulls: [] }), before, settings);
    const sendAnswered = async (status: number, body: unknown) => {
      const results = await act(next.actions, { repo, client: answering(status, body) });
      return {
        due: keepSent(before, next.state, next.actions, results).reopenDue,
        log: droppedReopens(next.actions, results),
      };
    };
    const gone = { errors: [{ type: "UNPROCESSABLE", message: "The branch is gone." }] };
    expect(await sendAnswered(200, gone)).toEqual({
      due: {},
      log: ["REOPEN_DUE_DROPPED #1: GitHub refused the reopen"],
    });
    const serverSide = {
      errors: [{ message: "Something went wrong while executing your query." }],
    };
    for (const [status, body] of [
      [502, { message: "Bad gateway" }],
      [401, { message: "Bad credentials" }],
      [200, serverSide],
    ] as const) {
      expect(await sendAnswered(status, body)).toEqual({ due, log: [] });
    }
  });

  test("a first reopen GitHub refuses itself after its close went out is still kept due", async () => {
    const first = pass(snapshot({ pulls: [noop()] }), stateWith(), settings);
    const gone = { errors: [{ type: "NOT_FOUND", message: "Could not resolve to a node." }] };
    const sends: string[] = [];
    const client = answering(200, gone, (kind) => {
      sends.push(kind);
      return kind === "reopen";
    });
    const results = await act(first.actions, { repo, client });
    expect(sends).toContain("close");
    const saved = keepSent(stateWith(), first.state, first.actions, results);
    expect(saved.reopenDue["1"]).toMatchObject({ pullId: "PR_1", head: headOf(1) });
    expect(droppedReopens(first.actions, results)).toEqual([]);
  });

  test("shadow mode keeps a due reopen due", async () => {
    const due = { "1": { pullId: "PR_1", head: headOf(1), at: ago(5) } };
    const before = stateWith({ reopenDue: due });
    const next = pass(snapshot({ pulls: [] }), before, settings);
    const results = await act(next.actions, { repo, client: undefined });
    expect(results.map((each) => each.outcome)).toContain("shadow");
    expect(keepSent(before, next.state, next.actions, results).reopenDue).toEqual(due);
  });

  test("a due reopen whose close time can't be read counts as expired", () => {
    const unreadable = pass(
      snapshot({ pulls: [] }),
      stateWith({ reopenDue: { "1": { pullId: "PR_1", head: headOf(1), at: "" } } }),
      settings,
    );
    expect(actionsOf(unreadable, "reopen")).toEqual([]);
    expect(logText(unreadable)).toContain("REOPEN_DUE_EXPIRED #1");
  });
});
