import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import type { PullHistory } from "./history.ts";
import { historyReport } from "./history-report.ts";
import { measure, pullStages } from "./measure.ts";

const day = "2026-11-23T";

/** Ready 10:00, last push 10:20, green 10:35, approved 10:40, queued 10:45, merged 10:55. */
const quick: PullHistory = {
  number: 1,
  fastTrack: false,
  createdAt: `${day}09:50:00Z`,
  readyAt: `${day}10:00:00Z`,
  mergedAt: `${day}10:55:00Z`,
  heads: [{ sha: "a".repeat(40), at: `${day}10:20:00Z`, forced: false }],
  runs: [
    {
      head: "a".repeat(40),
      createdAt: `${day}10:20:00Z`,
      completedAt: `${day}10:35:00Z`,
      conclusion: "success",
      redKinds: [],
    },
  ],
  approvals: [{ at: `${day}10:40:00Z`, head: "aaaaaaa" }],
  changeRequests: [],
  queue: [{ at: `${day}10:45:00Z`, kind: "added", reason: null }],
};

/** Red on its first head for the unsigned note, then a new head, merged at 12:00 after two queue entries. */
const slow: PullHistory = {
  ...quick,
  number: 2,
  mergedAt: `${day}12:00:00Z`,
  heads: [
    { sha: "a".repeat(40), at: `${day}10:00:00Z`, forced: false },
    { sha: "b".repeat(40), at: `${day}10:40:00Z`, forced: false },
  ],
  runs: [
    {
      head: "a".repeat(40),
      createdAt: `${day}10:00:00Z`,
      completedAt: `${day}10:15:00Z`,
      conclusion: "failure",
      redKinds: ["unsigned-note"],
    },
    {
      head: "b".repeat(40),
      createdAt: `${day}10:40:00Z`,
      completedAt: `${day}10:55:00Z`,
      conclusion: "success",
      redKinds: [],
    },
  ],
  approvals: [{ at: `${day}11:00:00Z`, head: "bbbbbbb" }],
  queue: [
    { at: `${day}11:05:00Z`, kind: "added", reason: null },
    { at: `${day}11:20:00Z`, kind: "removed", reason: "FAILED_CHECKS" },
    { at: `${day}11:40:00Z`, kind: "added", reason: null },
  ],
};

verifies("paperclip.merge-control-backtest", () => {
  test("the five stages add up to ready → merged", () => {
    const { stages, total, complete } = pullStages(quick);
    expect(stages).toEqual({
      readyToLastPush: 20,
      lastPushToGreen: 15,
      greenToApproval: 5,
      approvedToQueued: 5,
      queuedToMerged: 10,
    });
    expect(total).toBe(55);
    expect(complete).toBe(true);
  });

  test("a draft's light run is not the green run: B is the full run after ready", () => {
    const draft: PullHistory = {
      ...quick,
      heads: [{ sha: "a".repeat(40), at: `${day}09:50:00Z`, forced: false }],
      runs: [
        {
          head: "a".repeat(40),
          createdAt: `${day}09:50:00Z`,
          completedAt: `${day}09:58:00Z`,
          conclusion: "success",
          redKinds: [],
        },
        {
          head: "a".repeat(40),
          createdAt: `${day}10:00:00Z`,
          completedAt: `${day}10:30:00Z`,
          conclusion: "success",
          redKinds: [],
        },
      ],
      approvals: [{ at: `${day}10:35:00Z`, head: "aaaaaaa" }],
    };
    expect(pullStages(draft).stages).toMatchObject({
      readyToLastPush: 0,
      lastPushToGreen: 30,
      greenToApproval: 5,
    });
  });

  test("the headline numbers, the rounds and the queue re-entries", () => {
    const result = measure([quick, slow]);
    expect(result.headline).toMatchObject({
      pulls: 2,
      medianRunsPerPull: 1,
      meanHeadsPerPull: 1.5,
      firstHeadShare: 0.5,
      redPullShare: 0.5,
      unsignedRedShare: 1,
      rebasedAfterApprovalShare: 0,
    });
    expect(result.rounds).toEqual([
      { cause: "commit-after-red", changes: 1, pullShare: 0.5, medianWait: 40 },
    ]);
    expect(result.queue).toEqual({
      queuedMoreThanOnceShare: 0.5,
      medianLostToRequeues: 35,
      removalsByReason: { FAILED_CHECKS: 1 },
    });
  });

  test("the printed report puts the merge-time report's numbers beside the backtest's", () => {
    const text = historyReport({
      version: 1,
      from: `${day}00:00:00Z`,
      to: `${day}23:00:00Z`,
      pulls: [quick],
    });
    expect(text).toContain("| Median ready → merged (min) | 55 | 73 | 25% |");
    expect(text).toContain("| A. ready → last push | 20 | 20 | 20 | 20 | 36% |");
  });
});
