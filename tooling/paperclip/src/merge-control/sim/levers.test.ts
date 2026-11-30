import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import type { PullHistory, PullRun } from "./history.ts";
import { leverReport } from "./lever-report.ts";
import { leversNamed } from "./levers.ts";
import { measure, pullStages } from "./measure.ts";

const day = "2026-11-23T";
const a = "a".repeat(40);
const b = "b".repeat(40);

const run = (
  head: string,
  from: string,
  to: string,
  conclusion: string,
  redKinds: PullRun["redKinds"] = [],
): PullRun => ({
  head,
  createdAt: `${day}${from}:00Z`,
  completedAt: `${day}${to}:00Z`,
  conclusion,
  redKinds,
});

/** Ready 10:00, pushed 10:20, green 10:35, approved 10:40, queued 10:45, merged 10:55. */
const quick: PullHistory = {
  number: 1,
  fastTrack: false,
  createdAt: `${day}09:50:00Z`,
  readyAt: `${day}10:00:00Z`,
  mergedAt: `${day}10:55:00Z`,
  heads: [{ sha: a, at: `${day}10:20:00Z`, forced: false }],
  runs: [run(a, "10:20", "10:35", "success")],
  approvals: [{ at: `${day}10:40:00Z`, head: "aaaaaaa" }],
  changeRequests: [],
  queue: [{ at: `${day}10:45:00Z`, kind: "added", reason: null }],
};

/** Red at 10:14 on its first head for `kinds`, a new head at 10:25 (forced or not), green at 10:40, merged 11:00. */
const redThenFixed = (kinds: PullRun["redKinds"], forced: boolean): PullHistory => ({
  ...quick,
  number: 2,
  mergedAt: `${day}11:00:00Z`,
  heads: [
    { sha: a, at: `${day}10:00:00Z`, forced: false },
    { sha: b, at: `${day}10:25:00Z`, forced },
  ],
  runs: [run(a, "10:00", "10:14", "failure", kinds), run(b, "10:25", "10:40", "success")],
  approvals: [{ at: `${day}10:45:00Z`, head: "bbbbbbb" }],
  queue: [{ at: `${day}10:50:00Z`, kind: "added", reason: null }],
});

const history = (pulls: readonly PullHistory[]) => ({
  version: 1 as const,
  from: `${day}00:00:00Z`,
  to: `${day}23:00:00Z`,
  pulls,
});

const [failFast, baseReuse, liveCloud, flakeReruns, jumpLimits] = leversNamed("all");

verifies("paperclip.merge-control-levers", () => {
  test("fail fast ends a red run the guard fails after 2 minutes, and the next head comes that much earlier", () => {
    const [pull] = failFast?.apply([redThenFixed(["unsigned-note"], false)]) ?? [];
    expect(pull?.runs[0]?.completedAt).toBe(`${day}10:02:00.000Z`);
    expect(pull?.heads[1]?.at).toBe(`${day}10:13:00.000Z`);
    expect(pull === undefined ? null : pullStages(pull).total).toBe(48);
  });

  test("fail fast leaves a build failure alone", () => {
    const [pull] = failFast?.apply([redThenFixed(["build"], false)]) ?? [];
    expect(pull?.mergedAt).toBe(`${day}11:00:00.000Z`);
  });

  test("reusing the merge base's results shortens stage B", () => {
    const before = measure([quick]).stages.lastPushToGreen.median;
    const after = measure(baseReuse?.apply([quick]) ?? []).stages.lastPushToGreen.median;
    expect([before, after]).toEqual([15, 10.5]);
  });

  test("Live cloud off the merge gate shortens queued → merged, never below zero", () => {
    const [pull] = liveCloud?.apply([quick]) ?? [];
    expect(pull === undefined ? null : pullStages(pull).stages.queuedToMerged).toBe(0);
  });

  test("Live cloud off the merge gate takes no more than queued → merged: 5 min stay 5 min", () => {
    const [pull] = liveCloud?.apply([{ ...quick, mergedAt: `${day}10:50:00Z` }]) ?? [];
    expect(pull?.mergedAt).toBe(`${day}10:45:00.000Z`);
    expect(pull?.approvals[0]?.at).toBe(`${day}10:40:00.000Z`);
  });

  test("a known flake is rerun at once: the round and its wait are gone", () => {
    const flaky = redThenFixed(["other"], true);
    const before = measure([flaky]);
    const after = measure(flakeReruns?.apply([flaky]) ?? []);
    expect(before.rounds.map((row) => row.cause)).toEqual(["force-push-after-red"]);
    expect(after.rounds).toEqual([]);
    expect(after.headline.meanHeadsPerPull).toBe(1);
    expect(after.stages.total.median).toBe(before.stages.total.median - 11);
  });

  test("a fix pushed after a red build is not a flake", () => {
    const fixed = redThenFixed(["build"], true);
    expect(measure(flakeReruns?.apply([fixed]) ?? []).rounds).toHaveLength(1);
  });

  test("today's jump limit: a fast-track entry with 4 queued no longer cancels their groups, and waits itself", () => {
    // Four queued at 10:45 merge at 11:45; the jumper, queued at 11:00, merges at 11:15. A group's run is 60 min.
    const queued = [3, 4, 5, 6].map((number) => ({
      ...quick,
      number,
      mergedAt: `${day}11:45:00Z`,
    }));
    const jumper: PullHistory = {
      ...quick,
      number: 7,
      fastTrack: true,
      queue: [{ at: `${day}11:00:00Z`, kind: "added", reason: null }],
      mergedAt: `${day}11:15:00Z`,
    };
    const after = jumpLimits?.apply([...queued, jumper]) ?? [];
    expect(after.map((pull) => pull.mergedAt.slice(11, 16))).toEqual([
      "11:30",
      "11:30",
      "11:30",
      "11:30",
      "12:15",
    ]);
  });

  test("today's jump limit: a jumper queued during a second jump keeps its own wait in either order", () => {
    // X jumps at 11:00 over four; Y jumps at 11:05 over those four and X. A group run is 15 min:
    // X waits 15 longer for its own jump and loses 5 less to Y's, whichever of them comes first.
    const queued = [3, 4, 5, 6].map((number) => ({
      ...quick,
      number,
      mergedAt: `${day}11:45:00Z`,
    }));
    const fast = (number: number, at: string, mergedAt: string): PullHistory => ({
      ...quick,
      number,
      fastTrack: true,
      queue: [{ at: `${day}${at}:00Z`, kind: "added", reason: null }],
      mergedAt: `${day}${mergedAt}:00Z`,
    });
    const x = fast(7, "11:00", "11:15");
    const y = fast(8, "11:05", "11:20");
    const mergedX = (pulls: PullHistory[]) =>
      (jumpLimits?.apply(pulls) ?? []).find((pull) => pull.number === 7)?.mergedAt;
    expect(mergedX([...queued, x, y])).toBe(mergedX([...queued, y, x]));
    expect(mergedX([...queued, y, x])).toBe(`${day}11:25:00.000Z`);
  });

  test("today's jump limit: no jump while another fast-track pull request is queued, even with more than 8", () => {
    // Nine queued, one of them fast-track: today's rule holds the jump too.
    const queued = [3, 4, 5, 6, 7, 8, 9, 10, 11].map((number) => ({
      ...quick,
      number,
      fastTrack: number === 11,
      mergedAt: `${day}11:45:00Z`,
    }));
    const jumper: PullHistory = {
      ...quick,
      number: 12,
      fastTrack: true,
      queue: [{ at: `${day}11:00:00Z`, kind: "added", reason: null }],
      mergedAt: `${day}11:15:00Z`,
    };
    const after = jumpLimits?.apply([...queued, jumper]) ?? [];
    expect(after.at(-1)?.mergedAt).toBe(`${day}12:15:00.000Z`);
    expect(after[0]?.mergedAt).toBe(`${day}11:30:00.000Z`);
  });

  test("the report prints each lever's headline and stage tables next to the baseline", () => {
    const text = leverReport(
      history([quick, redThenFixed(["other"], true)]),
      leversNamed("base-reuse, flake-reruns"),
    );
    expect(text).toContain("## Reuse the merge base's test results (HAL-17657, `base-reuse`)");
    expect(text).toContain(
      "| B. last push → CI green on the final head | 15 | 10.5 | 15 | 10.5 | 4.5 |",
    );
    expect(text).toContain("## Known-flake reruns (HAL-17685, `flake-reruns`)");
    expect(text).toContain("| Heads per pull request (mean) | 1.5 | 1 | -0.5 |");
    expect(text).toContain("New heads after ready: 1 → 0.");
  });

  test("an unknown lever stops with the list of levers", () => {
    expect(() => leversNamed("fail-slow")).toThrow(
      'unknown lever "fail-slow"; the levers are fail-fast, base-reuse, live-cloud-off-gate, flake-reruns, jump-limits or all.',
    );
  });
});
