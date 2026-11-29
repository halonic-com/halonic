import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import { act, type BranchRebaser } from "./act.ts";
import {
  actionsOf,
  boardLogin,
  enqueued,
  headOf,
  logText,
  pass,
  pull,
  said,
  snapshot,
  testSettings,
} from "./merge-control.test-helper.ts";
import type { GatePull } from "./snapshot.ts";
import type { MergeAction } from "./state.ts";
import type { QueueWriteClient } from "./write-client.ts";

const rebaseOn = { ...testSettings, rebase: true, rebasesPerPass: 4 };
const conflicting = { mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" } as const;
const fastTrack = { labels: ["built-on:paperclip", "fast-track"], fastTrackBy: boardLogin };

function rebased(pulls: GatePull[], settings = rebaseOn) {
  const decision = pass(snapshot({ pulls }), undefined, settings);
  return { decision, numbers: actionsOf(decision, "update-branch").map((each) => each.number) };
}

verifies("paperclip.merge-control-rebase", () => {
  test("rebases conflicting approved or ready pull requests, fast-track first, then queue-bound, then the rest", () => {
    const { numbers } = rebased([
      pull(2, { ...conflicting, texts: [] }),
      pull(3, conflicting),
      pull(5, { ...conflicting, ...fastTrack }),
      pull(4, { mergeStateStatus: "BEHIND" }),
      pull(6, { ...conflicting, draft: true }),
      pull(7, { ...conflicting, texts: [], checks: [] }),
    ]);
    expect(numbers).toEqual([5, 3, 2]);
  });

  test("names the pull request, its branch and the head it read", () => {
    const { decision } = rebased([pull(3, conflicting)]);
    expect(actionsOf(decision, "update-branch")).toEqual([
      {
        kind: "update-branch",
        number: 3,
        pullId: "PR_3",
        branch: "mateo/HAL-3-thing",
        head: headOf(3),
        why: "conflicts with main",
      },
    ]);
  });

  test("leaves a pull request only behind main to the queue, and rebases nothing while it is off", () => {
    const behind = pull(4, { mergeStateStatus: "BEHIND" });
    const on = rebased([behind]);
    expect(on.numbers).toEqual([]);
    expect(enqueued(on.decision)).toEqual([4]);
    expect(rebased([pull(3, conflicting)], testSettings).numbers).toEqual([]);
  });

  test("sends at most the per-pass number, and the rest wait", () => {
    const pulls = [pull(2, conflicting), pull(3, conflicting), pull(5, conflicting)];
    const { decision, numbers } = rebased(pulls, { ...rebaseOn, rebasesPerPass: 1 });
    expect(numbers).toEqual([2]);
    expect(logText(decision)).toContain("2 more wait for the next pass");
  });

  test("asks once per head: the same head isn't asked again, a new one is", () => {
    const first = pass(snapshot({ pulls: [pull(3, conflicting)] }), undefined, rebaseOn);
    const again = pass(snapshot({ pulls: [pull(3, conflicting)] }), first.state, rebaseOn);
    expect(actionsOf(again, "update-branch")).toEqual([]);
    const pushed = pull(3, { ...conflicting, head: headOf(3, 1) });
    const after = pass(snapshot({ pulls: [pushed] }), first.state, rebaseOn);
    expect(actionsOf(after, "update-branch").map((each) => each.head)).toEqual([headOf(3, 1)]);
  });

  test("a rebased head keeps its approval only with an identical patch-id", () => {
    const old = headOf(1);
    const head = headOf(1, 1);
    const texts = [said(`Liam: approved on head \`${old.slice(0, 7)}\``)];
    const facts = (patch: string) =>
      snapshot({
        pulls: [pull(1, { head, texts })],
        patchIds: { [old.slice(0, 7)]: "p1", [head]: patch },
      });
    expect(enqueued(pass(facts("p1"), undefined, rebaseOn))).toEqual([1]);
    expect(enqueued(pass(facts("p2"), undefined, rebaseOn))).toEqual([]);
  });
});

verifies("paperclip.branch-update-write-scope", () => {
  const update: MergeAction = {
    kind: "update-branch",
    number: 3,
    pullId: "PR_3",
    branch: "mateo/HAL-3-thing",
    head: headOf(3),
    why: "conflicts with main",
  };
  const queue: QueueWriteClient = { send: vi.fn(async () => undefined) };
  const repo = "acme/tools";

  test("an update-branch goes only through the branch client, never the queue one", async () => {
    const branch: BranchRebaser = { rebase: vi.fn(async () => ({ kind: "rebased" as const })) };
    expect(await act([update], { repo, client: queue, branch })).toEqual([
      { action: "update-branch #3", outcome: "sent" },
    ]);
    expect(branch.rebase).toHaveBeenCalledWith({ repo, number: 3, head: headOf(3) });
    expect(queue.send).not.toHaveBeenCalled();
  });

  test("without a branch client nothing is sent; a refusal is a failure with its reason", async () => {
    expect(await act([update], { repo, client: queue })).toEqual([
      { action: "update-branch #3", outcome: "shadow" },
    ]);
    const refused: BranchRebaser = {
      rebase: async () => ({ kind: "refused", reason: "GitHub answered 200: merge conflict" }),
    };
    expect(await act([update], { repo, client: queue, branch: refused })).toEqual([
      {
        action: "update-branch #3",
        outcome: "failed",
        error: "GitHub answered 200: merge conflict",
      },
    ]);
  });
});
