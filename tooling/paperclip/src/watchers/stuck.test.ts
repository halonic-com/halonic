import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { now } from "../fast-track/fast-track.test-helper.ts";
import { readTaskWatchSettings } from "../plugin/task-watch-settings.ts";
import {
  emptyRunaway,
  emptyStuck,
  type RunawayState,
  runawayPass,
  runawayText,
  type StuckFacts,
  type StuckState,
  stuckPass,
  stuckText,
  type WatchedTask,
} from "./stuck.ts";

const minute = 60_000;

/** `minutes` before the test's now, ISO. */
function ago(minutes: number): string {
  return new Date(now.getTime() - minutes * minute).toISOString();
}

/** A task in progress with no run, last touched `minutes` ago. */
function idle(
  identifier: string,
  minutes: number,
  changes: Partial<WatchedTask> = {},
): WatchedTask {
  return {
    id: `task-${identifier}`,
    identifier,
    status: "in_progress",
    running: false,
    lastActivityAt: ago(minutes),
    ...changes,
  };
}

const quiet: StuckFacts = {
  openPull: false,
  unreadRepo: false,
  openBlocker: false,
  newestCommentAt: undefined,
};

/** One `stuck` pass with each task's facts from `facts` (none known: quiet), at `at`. */
function stuck(
  tasks: readonly WatchedTask[],
  options: {
    before?: StuckState;
    facts?: Record<string, Partial<StuckFacts>>;
    /** Tasks whose Paperclip reads fail. */
    failing?: readonly string[];
    hours?: number;
    at?: Date;
  } = {},
) {
  const read: string[] = [];
  const facts = (task: WatchedTask): StuckFacts => ({
    ...quiet,
    ...options.facts?.[task.identifier],
  });
  const pass = stuckPass(options.before ?? emptyStuck, {
    tasks,
    seen: facts,
    read: async (task) => {
      read.push(task.identifier);
      return options.failing?.includes(task.identifier) ? undefined : facts(task);
    },
    hours: options.hours ?? 6,
    now: options.at ?? now,
  });
  return pass.then((result) => ({ ...result, read }));
}

verifies("paperclip.merge-watchers-stuck", () => {
  describe("stuck", () => {
    test("reports a task idle 6 h 1 min once, and not one idle 5 h 59 min", async () => {
      const tasks = [idle("HAL-1", 6 * 60 + 1), idle("HAL-2", 6 * 60 - 1)];
      const first = await stuck(tasks);
      expect(first.reports).toEqual([{ identifier: "HAL-1", idleSince: ago(361), hours: 6 }]);
      // Only the task idle long enough costs reads.
      expect(first.read).toEqual(["HAL-1"]);
      const second = await stuck(tasks, { before: first.state });
      expect(second.reports).toEqual([]);
      expect(second.state).toEqual(first.state);
    });

    test("leaves an idle task with an open pull request, an open blocker or an unread repository alone", async () => {
      const tasks = [idle("HAL-1", 400), idle("HAL-2", 400), idle("HAL-3", 400)];
      const pass = await stuck(tasks, {
        facts: {
          "HAL-1": { openPull: true },
          "HAL-2": { openBlocker: true },
          "HAL-3": { unreadRepo: true },
        },
      });
      expect(pass.reports).toEqual([]);
      expect(pass.state).toEqual(emptyStuck);
      // The snapshot settles HAL-1 and HAL-3 before any read.
      expect(pass.read).toEqual(["HAL-2"]);
    });

    test("skips a task it couldn't read and keeps what was saved for it", async () => {
      const tasks = [idle("HAL-1", 400), idle("HAL-2", 400)];
      const first = await stuck(tasks);
      const second = await stuck(tasks, { before: first.state, failing: ["HAL-1"] });
      expect(second.reports).toEqual([]);
      expect(second.state).toEqual(first.state);
      const fresh = await stuck(tasks, { failing: ["HAL-1"] });
      expect(fresh.reports.map((report) => report.identifier)).toEqual(["HAL-2"]);
    });

    test("counts only a task in progress with no run", async () => {
      const pass = await stuck([
        idle("HAL-1", 400, { status: "todo" }),
        idle("HAL-2", 400, { running: true }),
        idle("HAL-3", 400, { lastActivityAt: null }),
      ]);
      expect(pass.reports).toEqual([]);
      expect(pass.read).toEqual([]);
    });

    test("takes a newer comment as activity", async () => {
      const pass = await stuck([idle("HAL-1", 400)], {
        facts: { "HAL-1": { newestCommentAt: ago(60) } },
      });
      expect(pass.reports).toEqual([]);
    });

    test("reports a task again after new activity, once it is idle again", async () => {
      const first = await stuck([idle("HAL-1", 400)]);
      const later = new Date(now.getTime() + 7 * 60 * minute);
      const again = await stuck([idle("HAL-1", 0)], { before: first.state, at: later });
      expect(again.reports.map((report) => report.identifier)).toEqual(["HAL-1"]);
    });

    test("names the threshold and each task's identifier and idle time, no task text", () => {
      const text = stuckText([{ identifier: "HAL-1", idleSince: ago(400), hours: 6 }], 6);
      expect(text).toContain("for 6 hours or more");
      expect(text).toMatch(/^- HAL-1: idle since .+ \(6 h\)$/m);
    });
  });

  describe("runaway", () => {
    test("lets a builder on a 15-minute heartbeat do 30 runs in a day", () => {
      expect(heartbeat(30, 32).reports).toEqual([]);
    });

    test("reports 33 runs in a day once", () => {
      const { reports, state } = heartbeat(33, 32);
      expect(reports).toEqual(["HAL-1 33"]);
      // The same run seen again, and the next ones, don't report it again within 24 hours.
      const next = runawayPass(state, {
        tasks: [idle("HAL-1", 0, { running: true, runId: "run-33" })],
        limit: 32,
        now: new Date(now.getTime() + 15 * minute),
      });
      expect(next.reports).toEqual([]);
    });

    test("forgets runs older than 24 hours", () => {
      const { state } = heartbeat(20, 32);
      const pass = runawayPass(state, {
        tasks: [idle("HAL-1", 0)],
        limit: 32,
        now: new Date(now.getTime() + 25 * 60 * minute),
      });
      expect(pass.state.runs).toEqual({});
    });

    test("names the limit and each task's run count", () => {
      expect(runawayText([{ identifier: "HAL-1", runs: 33 }], 32)).toBe(
        "Runaway: 1 task has had more than 32 runs in the last 24 hours:\n- HAL-1: 33 runs",
      );
    });
  });

  describe("settings", () => {
    test("default to 6 hours and 32 runs", () => {
      expect(readTaskWatchSettings({})).toEqual({
        improvementsTask: "",
        stuckHours: 6,
        runawayRunsPerDay: 32,
        readerAlertTask: "",
      });
    });

    test("take effect when changed, without a code change", async () => {
      const settings = readTaskWatchSettings({ stuckHours: 2, runawayRunsPerDay: 10 });
      const stuckPassed = await stuck([idle("HAL-1", 121), idle("HAL-2", 119)], {
        hours: settings.stuckHours,
      });
      expect(stuckPassed.reports.map((report) => report.identifier)).toEqual(["HAL-1"]);
      expect(heartbeat(10, settings.runawayRunsPerDay).reports).toEqual([]);
      expect(heartbeat(11, settings.runawayRunsPerDay).reports).toEqual(["HAL-1 11"]);
    });

    test("fall back to the defaults for a value that isn't a positive number", () => {
      const settings = readTaskWatchSettings({ stuckHours: -1, runawayRunsPerDay: "many" });
      expect(settings.stuckHours).toBe(6);
      expect(settings.runawayRunsPerDay).toBe(32);
    });
  });
});

/** A run on HAL-1 every 15 minutes, `count` of them ending at now, each seen by a pass; the reports. */
function heartbeat(count: number, limit: number) {
  let state: RunawayState = emptyRunaway;
  const reports: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const pass = runawayPass(state, {
      tasks: [idle("HAL-1", 0, { running: true, runId: `run-${index}` })],
      limit,
      now: new Date(now.getTime() - (count - 1 - index) * 15 * minute),
    });
    state = pass.state;
    reports.push(...pass.reports.map((report) => `${report.identifier} ${report.runs}`));
  }
  return { reports, state };
}
