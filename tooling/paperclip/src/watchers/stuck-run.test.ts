import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { now, pull, repo } from "../fast-track/fast-track.test-helper.ts";
import { fakeHost, fakeJobContext } from "../plugin/fake-host.test-helper.ts";
import { readTaskWatchSettings } from "../plugin/task-watch-settings.ts";
import type { TaskRow } from "../pr-watcher/paperclip.ts";
import type { Snapshot } from "../snapshot/shape.ts";
import { runMergeWatchers, type WatchersSettings } from "./run.ts";

const minute = 60_000;

/** A task in progress with no run, last touched `minutes` before now, in project `web`. */
function idle(number: number, minutes: number, projectId = "tools"): TaskRow {
  return {
    id: `task-${number}`,
    identifier: `HAL-${number}`,
    assigneeAgentId: "agent-mateo",
    running: false,
    openChildren: false,
    monitorNextCheckAt: null,
    monitorLastTriggeredAt: null,
    status: "in_progress",
    lastActivityAt: new Date(now.getTime() - minutes * minute).toISOString(),
    projectId,
  };
}

const settings: WatchersSettings = {
  dryRun: false,
  wakeTasks: { Liam: "", Julian: "", Nora: "" },
  unhandledTask: "",
  boardLineTask: "",
  handQueueBranches: [],
  tasks: readTaskWatchSettings({ improvementsTask: "task-improvements" }),
};

/** HAL-2's pull request is open in `acme/tools`; `acme/secret` wasn't read. */
const snapshot: Snapshot = {
  version: 1,
  takenAt: now.toISOString(),
  closedWindowDays: 3,
  repos: [repo([pull(2)])],
  unreadRepos: ["acme/secret"],
};

verifies("paperclip.merge-watchers-stuck", () => {
  test("reports idle tasks once to Improvements, skipping an open PR, an open blocker and an unread repository", async () => {
    const { host, writes } = fakeHost([], {}, undefined, {
      "task-3": [{ id: "task-30", identifier: "HAL-30", status: "in_progress" }],
      "task-4": [{ id: "task-40", identifier: "HAL-40", status: "done" }],
    });
    const { ctx } = fakeJobContext({ host, configs: { acme: {} }, answers: {} });
    const tasks = [
      idle(1, 6 * 60 + 1),
      idle(2, 7 * 60),
      idle(3, 7 * 60),
      idle(4, 7 * 60),
      idle(5, 7 * 60, "secret"),
      // Still under 6 hours at the second pass, 5 minutes later.
      idle(6, 6 * 60 - 10),
    ];
    const input = {
      companyId: "acme",
      snapshot,
      repo: "acme/tools",
      settings,
      tasks,
      found: new Map([["HAL-2", [{ repo: "acme/tools", number: 2, branch: "mateo/HAL-2-thing" }]]]),
      byProject: new Map([
        ["tools", ["acme/tools"]],
        ["secret", ["acme/secret"]],
      ]),
    };
    await runMergeWatchers(ctx, { ...input, now });
    await runMergeWatchers(ctx, { ...input, now: new Date(now.getTime() + 5 * minute) });
    const comments = writes.filter((write) => write.kind === "comment");
    expect(comments).toHaveLength(1);
    const [report] = comments;
    expect(report?.issueId).toBe("task-improvements");
    const body = report?.kind === "comment" ? report.body : "";
    expect(body.match(/^- HAL-\d+/gm)).toEqual(["- HAL-1", "- HAL-4"]);
    expect(writes.filter((write) => write.kind === "wake").map((write) => write.issueId)).toEqual([
      "task-improvements",
    ]);
  });
});
