import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import type { GitHubQuery } from "../snapshot/graphql.ts";
import { takeSnapshot } from "../snapshot/read.ts";
import { snapshotFacts } from "./facts.ts";

/**
 * The watcher reads each queued pull request's group commit from the
 * snapshot's merge queue, so a hold on a replaced group wakes nobody
 * (HAL-21771).
 */

const repo = "halonic-com/halonic";
const newerGroup = "dff980edfaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function openNode(number: number, inQueue: boolean) {
  return {
    number,
    url: `https://github.com/${repo}/pull/${number}`,
    isDraft: false,
    mergeable: "MERGEABLE",
    updatedAt: "2026-11-29T20:10:00Z",
    isInMergeQueue: inQueue,
    headRefName: `tomas/HAL-${number}-work`,
    headRefOid: `${number}`.padEnd(40, "b"),
    baseRefName: "main",
    headRepository: { nameWithOwner: repo },
    labels: { nodes: [] },
    timelineItems: { nodes: [] },
    baseChanges: { nodes: [] },
    reopens: { nodes: [] },
    commits: {
      nodes: [
        {
          commit: {
            committedDate: "2026-11-29T20:00:00Z",
            statusCheckRollup: { contexts: { pageInfo: { hasNextPage: false }, nodes: [] } },
          },
        },
      ],
    },
    reviews: { nodes: [] },
    comments: { nodes: [] },
  };
}

function queueEntry(number: number, position: number, groupHead: string | null) {
  return {
    position,
    state: "AWAITING_CHECKS",
    enqueuedAt: "2026-11-29T20:05:00Z",
    estimatedTimeToMerge: null,
    solo: false,
    enqueuer: null,
    headCommit: groupHead === null ? null : { oid: groupHead, statusCheckRollup: null },
    pullRequest: { number },
  };
}

function page(nodes: readonly unknown[]) {
  return { pageInfo: { hasNextPage: false, endCursor: null }, nodes };
}

const notCalled = async (): Promise<never> => {
  throw new Error("not expected for an open pull request");
};

async function queueGroups() {
  const query: GitHubQuery = async (document) =>
    document.includes("query OpenPulls")
      ? {
          repository: {
            defaultBranchRef: { name: "main" },
            mergeQueue: {
              entries: { nodes: [queueEntry(7157, 1, newerGroup), queueEntry(7159, 2, null)] },
            },
            pullRequests: page([openNode(7157, true), openNode(7158, false), openNode(7159, true)]),
          },
        }
      : { repository: { pullRequests: page([]) } };
  const snapshot = await takeSnapshot({
    token: "shared",
    query,
    repos: [repo],
    now: new Date("2026-11-29T20:20:00Z"),
    fallback: async () => "pending" as const,
  });
  const read = snapshotFacts({ snapshot, query, fallback: notCalled, greenSince: notCalled });
  const facts = await read(
    [7157, 7158, 7159].map((number) => ({ repo, number, branch: `tomas/HAL-${number}-work` })),
  );
  return (number: number) => facts.get(`${repo}#${number}`)?.queueGroup;
}

verifies("paperclip.pr-watcher-held-requeued", () => {
  test("a queued pull request gets its queue entry's group commit", async () => {
    const groupOf = await queueGroups();
    expect(groupOf(7157)).toBe(newerGroup);
  });

  test("a pull request out of the queue gets no group commit", async () => {
    const groupOf = await queueGroups();
    expect(groupOf(7158)).toBeUndefined();
  });

  test("a queue entry without a group commit gives none", async () => {
    const groupOf = await queueGroups();
    expect(groupOf(7159)).toBeUndefined();
  });
});
