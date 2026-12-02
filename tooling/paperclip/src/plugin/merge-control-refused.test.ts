import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import type { ActResult } from "../merge-control/act.ts";
import { refusalReason, refusedEnqueues } from "../merge-control/enqueue-refused.ts";
import {
  ago,
  check,
  greenChecks,
  headOf,
  now,
  pull,
  snapshot,
} from "../merge-control/merge-control.test-helper.ts";
import type { GatePull } from "../merge-control/snapshot.ts";
import type { MergeAction } from "../merge-control/state.ts";
import { type MergeControlApi, mergeControlPass } from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import { withRequiredSettings } from "./required-settings.test-helper.ts";

const companyId = "company-1";
const token = { type: "secret_ref", secretId: "secret-1" };

/** What GitHub answers an enqueue of a head whose `ci-ok` it doesn't see (#5837). */
const ciOkExpected = 'Required status check "ci-ok" is expected.';

/** An act-mode context whose GitHub answers every enqueue with `refusal`, under `status`. */
function refusingGitHub(refusal = ciOkExpected, status = 200) {
  const stored = new Map<string, unknown>();
  const enqueues: string[] = [];
  const fetch = vi.fn(async (_url: string, init: { body?: string }) => {
    if (init.body?.includes("enqueuePullRequest") === true) {
      enqueues.push(init.body);
      if (status !== 200) {
        return { ok: false, status, json: async () => ({ message: refusal }) };
      }
      return { ok: true, status: 200, json: async () => ({ errors: [{ message: refusal }] }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) };
  });
  const info: string[] = [];
  const errors: string[] = [];
  const state = {
    get: async (key: { stateKey: string }) => stored.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      stored.set(key.stateKey, value);
    },
  };
  const ctx = {
    config: {
      get: async () =>
        withRequiredSettings({ mergeControl: { mode: "act" }, mergeQueueToken: token }),
    },
    secrets: { resolve: async () => "ghs_queue_token_for_tests" },
    http: { fetch },
    issues: { createComment: async () => ({}) },
    logger: { info: (line: string) => info.push(line), error: (line: string) => errors.push(line) },
  } as unknown as MergeControlApi;
  const lock = passLock(state as never);
  const passAt = async (minutes: number, pulls: GatePull[]) => {
    info.length = 0;
    const at = new Date(now.getTime() + minutes * 60_000);
    return await mergeControlPass(ctx, lock, companyId, at, async () => ({
      snapshot: snapshot({ pulls }),
      observed: [],
    }));
  };
  return { passAt, enqueues, info, errors };
}

verifies("paperclip.merge-control-reader-rules", () => {
  test("refused enqueue is logged", async () => {
    const github = refusingGitHub();
    const result = await github.passAt(0, [pull(3)]);
    const passLine = github.info.find((line) => line.startsWith("Merge control: pass: "));
    expect(passLine).toContain("added=- enqueueFailed=#3(ci-ok expected) candidatesPassing=");
    expect(result?.summary).toContain("; enqueues GitHub refused: 1 (#3)");

    expect(refusalReason(`Merge control: the enqueue write answered 200: ${ciOkExpected}.`)).toBe(
      "ci-ok expected",
    );
    expect(
      refusalReason(
        "Merge control: the enqueue write answered 200: Required workflow Guard notes failed.",
      ),
    ).toBe("Guard notes failed");
    const long = `Merge control: the enqueue write answered 422: ${"x".repeat(80)}.`;
    expect(refusalReason(long)).toBe("x".repeat(60));
  });

  test("refused enqueue alerts once and is not retried on the same head", async () => {
    const github = refusingGitHub();
    await github.passAt(0, [pull(3)]);
    expect(github.enqueues).toHaveLength(1);
    expect(github.errors).toEqual([
      `Merge control: gate disagrees with GitHub: it refused to enqueue #3 on head ${headOf(3).slice(0, 7)} (ci-ok expected); its checks are read again next pass and it isn't enqueued again on this head until they change`,
    ]);

    // Same head, same checks: not sent again, and no second alert.
    await github.passAt(1, [pull(3)]);
    expect(github.enqueues).toHaveLength(1);
    expect(github.info.join("\n")).toContain(
      "GitHub refused its enqueue at 12:00 (ci-ok expected)",
    );

    // The checks changed on the re-read: tried again; refused again on that head, still one alert.
    const rerun = check("ci-ok", "CI", { runCreatedAt: ago(-1), startedAt: ago(-1) });
    const changed = pull(3, { checks: [...greenChecks().slice(1), rerun] });
    await github.passAt(2, [changed]);
    expect(github.enqueues).toHaveLength(2);
    expect(github.info.join("\n")).toContain("enqueueRetry=#3 (checks changed");
    expect(github.errors).toHaveLength(1);

    // A new head goes in at once and alerts again when refused.
    await github.passAt(3, [pull(3, { head: headOf(3, 1) })]);
    expect(github.enqueues).toHaveLength(3);
    expect(github.errors).toHaveLength(2);
  });

  test("an enqueue answered 502 or rate-limited is retried next pass, not refused", async () => {
    for (const [status, message] of [
      [502, "Bad Gateway"],
      [403, "API rate limit exceeded"],
      [429, "Too Many Requests"],
      [200, "API rate limit exceeded"],
    ] as const) {
      const github = refusingGitHub(message, status);
      const result = await github.passAt(0, [pull(3)]);
      expect(result?.summary).not.toContain("enqueues GitHub refused");
      expect(github.errors).toEqual([]);
      // A 429 is GitHub's limit: the pass degrades, so the next one waits out the interval (HAL-18132).
      await github.passAt(6, [pull(3)]);
      expect(github.enqueues).toHaveLength(2);
    }
  });

  test("a write that never got GitHub's answer isn't a refusal", () => {
    const cost = { groupsCancelled: 0, runnerMinutes: 0 };
    const enqueue: MergeAction = {
      kind: "enqueue",
      number: 5,
      pullId: "PR_5",
      head: headOf(5),
      jump: false,
      cost,
    };
    const timedOut: ActResult = {
      action: "enqueue #5",
      outcome: "failed",
      error: "The operation timed out.",
    };
    expect(refusedEnqueues([enqueue], [timedOut])).toEqual([]);
    // GitHub's limit is never a refusal, even if its text read like GitHub's answer.
    const limited: ActResult = {
      action: "enqueue #5",
      outcome: "failed",
      error: "Merge control: the enqueue write answered 200: API rate limit exceeded.",
      limit: { notBefore: undefined },
    };
    expect(refusedEnqueues([enqueue], [limited])).toEqual([]);
  });
});

verifies("paperclip.merge-control-github-limits", () => {
  test("an enqueue GitHub's limit refuses with 200 degrades the pass and is sent again later", async () => {
    const github = refusingGitHub("API rate limit exceeded for installation.", 200);
    const result = await github.passAt(0, [pull(3)]);
    expect(result?.degraded).toBe(true);
    expect(result?.summary).not.toContain("enqueues GitHub refused");
    expect(github.errors).toEqual([]);
    await github.passAt(6, [pull(3)]);
    expect(github.enqueues).toHaveLength(2);
  });
});
