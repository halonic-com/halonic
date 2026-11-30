import type { RunSummary } from "@halonicjs/events";
import { KindedError } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { WorkspaceNotices } from "../inbox/workspace-notices.ts";
import { ServedNoticeRuns } from "./served-notice-runs.ts";
import { type PollTimer, runsPollInterval } from "./workspace-runs.ts";

const now = new Date("2026-11-16T12:00:00.000Z");

function failedRun(id: string, lastSeq = 5): RunSummary {
  return {
    id,
    hubId: "acme",
    workflowId: "digest",
    kind: "run",
    status: "failed",
    reason: "error",
    parentRunId: null,
    trigger: { routineId: "acme/morning" },
    startedAt: "2026-11-16T06:00:00.000Z",
    endedAt: "2026-11-16T06:01:00.000Z",
    lastSeq,
    cost: 1,
  } as unknown as RunSummary;
}

/** A timer the test ticks by hand. */
function manualTimer() {
  const ticks = new Set<() => void>();
  const timer: PollTimer = {
    every: (ms, tick) => {
      expect(ms).toBe(runsPollInterval);
      ticks.add(tick);
      return () => ticks.delete(tick);
    },
  };
  return {
    timer,
    active: () => ticks.size,
    tick: async () => {
      for (const tick of [...ticks]) tick();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

function answering(body: () => unknown) {
  const paths: string[] = [];
  const fetch = async (path: string) => {
    paths.push(path);
    return Response.json(body());
  };
  return { fetch, paths };
}

function noticesOf(runs: ServedNoticeRuns) {
  return new WorkspaceNotices({ runs, storage: undefined, location: "served", now: () => now });
}

verifies("studio.served-notices", () => {
  it("names the runs and says the month's budget as the computer's list gives them", async () => {
    const { fetch, paths } = answering(() => ({
      runs: [failedRun("r1")],
      names: {
        routines: { "acme/morning": "Morning digest" },
        workflows: { "acme/digest": "Digest" },
      },
      budget: { monthly: 50, currency: "EUR", monthSpent: 50 },
    }));
    const notices = await noticesOf(new ServedNoticeRuns({ fetch })).list();
    expect(paths).toEqual(["/api/notice-runs"]);
    expect(notices.map((notice) => notice.title)).toEqual([
      expect.stringContaining("This month's estimated spend reached its budget of €50.00."),
      expect.stringMatching(/^Morning digest failed at /),
    ]);
  });

  it("fails the list, as internal, when the computer refuses it or answers something else", async () => {
    const refusing = new ServedNoticeRuns({
      fetch: async () => new Response("no", { status: 500 }),
    });
    const refused = await refusing.list().catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(KindedError);
    expect((refused as KindedError).kind).toBe("internal");
    const odd = new ServedNoticeRuns(answering(() => ({ runs: [{ id: "r1" }] })));
    expect(((await odd.list().catch((error: unknown) => error)) as KindedError).kind).toBe(
      "internal",
    );
  });

  it("has no notices from a computer on an older Halonic, which answers 404", async () => {
    const older = new ServedNoticeRuns({ fetch: async () => new Response("", { status: 404 }) });
    expect(await noticesOf(older).list()).toEqual([]);
  });

  it("reads again every 10 s and on focus, tells only a change, and lets go when nobody listens", async () => {
    let lastSeq = 5;
    const { fetch, paths } = answering(() => ({ runs: [failedRun("r1", lastSeq)] }));
    const clock = manualTimer();
    const focus = new Set<() => void>();
    const runs = new ServedNoticeRuns({
      fetch,
      timer: clock.timer,
      onFocus: (listener) => {
        focus.add(listener);
        return () => focus.delete(listener);
      },
    });
    let heard = 0;
    const stop = runs.subscribe(() => {
      heard += 1;
    });
    // The first read on subscribing sets what was seen, so the tick has something to compare.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await clock.tick();
    expect(heard).toBe(0);
    lastSeq = 6;
    for (const listener of focus) listener();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(heard).toBe(1);
    stop();
    expect([clock.active(), focus.size]).toEqual([0, 0]);
    expect(paths.length).toBe(3);
  });
});
