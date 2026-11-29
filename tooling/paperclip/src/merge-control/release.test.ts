import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import {
  boardLogin,
  enqueued,
  entry,
  headOf,
  logText,
  now,
  pass,
  pull,
  snapshot,
  stateWith,
} from "./merge-control.test-helper.ts";
import type { GatePull, MergeSnapshot, RunFact } from "./snapshot.ts";

function fast(number: number): GatePull {
  return pull(number, { labels: ["built-on:paperclip", "fast-track"], fastTrackBy: boardLogin });
}

/** 14 held pull requests, #13 and #14 fast-track, as on 24 Nov. */
const held = [...Array.from({ length: 12 }, (_, index) => pull(index + 1)), fast(13), fast(14)];

/** A merge-group run of pull request `number`, in this status. */
function groupRun(number: number, status: string): RunFact {
  return {
    id: 7000 + number,
    headSha: `group-${number}`,
    status,
    conclusion: null,
    createdAt: now.toISOString(),
    branch: `gh-readonly-queue/main/pr-${number}-${headOf(number).slice(0, 7)}`,
  };
}

/** These pull requests with `queued` in the queue and their merge groups in `status`. */
function afterRelease(
  queued: readonly number[],
  status: string,
  pulls: readonly GatePull[] = held,
): MergeSnapshot {
  return snapshot({
    pulls,
    queue: queued.map((number, index) => entry(number, index + 1)),
    mergeGroupRuns: queued.map((number) => groupRun(number, status)),
  });
}

verifies("paperclip.merge-control-release-batches", () => {
  test("14 held pull requests and 4 free slots: the first pass releases 4, both fast-track ones among them", () => {
    const decision = pass(snapshot({ pulls: held }));
    const first = enqueued(decision);
    expect(first).toHaveLength(4);
    expect(first.slice(0, 2)).toEqual([13, 14]);
    expect(decision.state.release?.numbers).toEqual(first);
    expect(logText(decision)).toContain("RELEASE batch=#13,#14");
  });

  test("the next pass releases more only after the batch's groups report started", () => {
    const first = pass(snapshot({ pulls: held }));
    const batch = enqueued(first);

    const waiting = pass(afterRelease(batch, "queued"), first.state);
    expect(enqueued(waiting)).toEqual([]);
    expect(logText(waiting)).toContain("RELEASE_WAIT");
    expect(waiting.state.release?.numbers).toEqual(batch);

    const running = pass(afterRelease(batch, "in_progress"), waiting.state);
    const second = enqueued(running);
    expect(second).toHaveLength(4);
    expect(second.some((number) => batch.includes(number))).toBe(false);
    expect(running.state.release?.numbers).toEqual(second);
  });

  test("hosted jobs running don't start a batch: only a started large-runner job does", () => {
    const first = pass(snapshot({ pulls: held }));
    const batch = enqueued(first);
    const withJobs = (labels: readonly string[]): MergeSnapshot => ({
      ...afterRelease(batch, "in_progress"),
      groupJobLabels: Object.fromEntries(batch.map((number) => [`group-${number}`, labels])),
    });

    const hosted = pass(withJobs(["ubuntu-latest"]), first.state);
    expect(enqueued(hosted)).toEqual([]);
    expect(logText(hosted)).toContain("RELEASE_WAIT");

    const large = pass(withJobs(["ubuntu-latest", "large"]), hosted.state);
    expect(enqueued(large)).toHaveLength(4);
  });

  test("a group GitHub formed again waits for its new commit's jobs", () => {
    const first = pass(snapshot({ pulls: held }));
    const batch = enqueued(first);
    const facts = afterRelease(batch, "in_progress");
    const reformed: MergeSnapshot = {
      ...facts,
      queue: facts.queue.map((each) => ({ ...each, groupHead: `${each.groupHead}-again` })),
    };
    expect(enqueued(pass(reformed, first.state))).toEqual([]);
  });

  test("a fast-track pull request ready while a batch waits still goes in", () => {
    const normal = held.slice(0, 12);
    const first = pass(snapshot({ pulls: normal }));
    const facts = afterRelease(enqueued(first), "queued", [...normal, fast(20)]);
    const decision = pass(facts, first.state);
    expect(enqueued(decision)).toEqual([20]);
  });

  test("jobs already waiting for a large runner shrink the batch, to at least 1", () => {
    const capacity = (waiting: number): MergeSnapshot["capacity"] => ({
      freeQueueSlots: 4,
      waitingByLabel: { large: waiting },
      cancelledGroupsLastHour: 0,
    });
    const pulls = held.slice(0, 12);
    expect(enqueued(pass(snapshot({ pulls, capacity: capacity(2) })))).toHaveLength(2);
    expect(enqueued(pass(snapshot({ pulls, capacity: capacity(9) })))).toHaveLength(1);
    expect(enqueued(pass(snapshot({ pulls, capacity: null })))).toHaveLength(1);
  });

  test("no more ready pull requests than free slots: all go in and no release starts", () => {
    const decision = pass(snapshot({ pulls: held.slice(0, 3) }));
    expect(enqueued(decision)).toHaveLength(3);
    expect(decision.state.release).toBeNull();
  });

  test("a batch whose pull requests left the queue holds nothing up", () => {
    const before = stateWith({ release: { numbers: [1, 2], at: now.toISOString() } });
    const first = pass(snapshot({ pulls: held.slice(2, 5) }), before);
    expect(enqueued(first)).toEqual([3, 4, 5]);
    expect(first.state.release).toBeNull();
  });
});
