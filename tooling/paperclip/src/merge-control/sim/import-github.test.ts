import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { type HistoryNode, pullHistory, type RestRun } from "./import-github.ts";

const day = "2026-11-23T";
const sha = (letter: string) => letter.repeat(40);

/** A CI run of the branch, completed at `completed` with `conclusion`. */
function restRun(head: string, created: string, completed: string, conclusion: string): RestRun {
  return {
    id: 1,
    name: "CI",
    head_branch: "acme/HAL-1-cart",
    head_sha: sha(head),
    created_at: `${day}${created}Z`,
    updated_at: `${day}${completed}Z`,
    status: "completed",
    conclusion,
  };
}

/**
 * Opened 09:00 on head a (committed 08:50, run 09:01), ready 09:30. Head b
 * committed 09:40 is pushed at 09:55 (its run), head c is never run, head d
 * is force-pushed at 11:00 and merges. Approved in a review body, a change
 * request in a comment, removed once for a conflict and once as merged.
 */
const node: HistoryNode = {
  number: 42,
  createdAt: `${day}09:00:00Z`,
  mergedAt: `${day}12:00:00Z`,
  headRefName: "acme/HAL-1-cart",
  headRefOid: sha("d"),
  labels: { nodes: [] },
  timelineItems: {
    nodes: [
      {
        __typename: "PullRequestCommit",
        commit: { oid: sha("a"), committedDate: `${day}08:50:00Z` },
      },
      { __typename: "ReadyForReviewEvent", createdAt: `${day}09:30:00Z` },
      {
        __typename: "PullRequestCommit",
        commit: { oid: sha("b"), committedDate: `${day}09:40:00Z` },
      },
      {
        __typename: "PullRequestCommit",
        commit: { oid: sha("c"), committedDate: `${day}09:45:00Z` },
      },
      {
        __typename: "IssueComment",
        createdAt: `${day}10:00:00Z`,
        body: "Julian: changes requested on head `ccccccc`\n- [major] acme",
      },
      {
        __typename: "IssueComment",
        createdAt: `${day}10:05:00Z`,
        body: "> Liam: changes requested",
      },
      { __typename: "AddedToMergeQueueEvent", createdAt: `${day}10:30:00Z` },
      {
        __typename: "RemovedFromMergeQueueEvent",
        createdAt: `${day}10:45:00Z`,
        reason: "Merge conflict",
      },
      {
        __typename: "HeadRefForcePushedEvent",
        createdAt: `${day}11:00:00Z`,
        afterCommit: { oid: sha("d") },
      },
      {
        __typename: "PullRequestReview",
        submittedAt: `${day}11:20:00Z`,
        state: "COMMENTED",
        body: "Julian: approved on head `ddddddd`",
      },
      { __typename: "AddedToMergeQueueEvent", createdAt: `${day}11:30:00Z` },
      { __typename: "RemovedFromMergeQueueEvent", createdAt: `${day}12:00:00Z`, reason: "MERGED" },
    ],
  },
};

const runs = [
  restRun("z", "08:00:00", "08:10:00", "success"),
  restRun("a", "09:01:00", "09:15:00", "failure"),
  restRun("b", "09:55:00", "10:10:00", "success"),
  restRun("d", "11:01:00", "11:15:00", "success"),
  restRun("d", "12:30:00", "12:40:00", "success"),
];

verifies("paperclip.merge-control-backtest", () => {
  test("the importer reads heads at their push, runs in the pull request's lifetime, approvals, change requests and queue removals", () => {
    const pull = pullHistory(node, runs);
    expect(pull).toMatchObject({
      number: 42,
      fastTrack: false,
      readyAt: `${day}09:30:00Z`,
      mergedAt: `${day}12:00:00Z`,
      heads: [
        { sha: sha("a"), at: `${day}09:01:00Z`, forced: false },
        { sha: sha("b"), at: `${day}09:55:00Z`, forced: false },
        { sha: sha("d"), at: `${day}11:00:00Z`, forced: true },
      ],
      approvals: [{ at: `${day}11:20:00Z`, head: "ddddddd" }],
      changeRequests: [`${day}10:00:00Z`],
      queue: [
        { at: `${day}10:30:00Z`, kind: "added", reason: null },
        { at: `${day}10:45:00Z`, kind: "removed", reason: "MERGE_CONFLICT" },
        { at: `${day}11:30:00Z`, kind: "added", reason: null },
      ],
    });
    expect(pull?.runs.map((run) => [run.head.slice(0, 1), run.createdAt])).toEqual([
      ["a", `${day}09:01:00Z`],
      ["b", `${day}09:55:00Z`],
      ["d", `${day}11:01:00Z`],
    ]);
  });

  test("a merged head that no run tested and nothing force-pushed keeps its commit time", () => {
    const quiet: HistoryNode = {
      ...node,
      headRefOid: sha("c"),
      timelineItems: { nodes: node.timelineItems.nodes.slice(0, 4) },
    };
    expect(
      pullHistory(quiet, runs.slice(1, 3))?.heads.find((head) => head.sha === sha("c")),
    ).toEqual({
      sha: sha("c"),
      at: `${day}09:45:00Z`,
      forced: false,
    });
  });

  test("a pull request that never merged has no history", () => {
    expect(pullHistory({ ...node, mergedAt: null }, runs)).toBeNull();
  });
});
