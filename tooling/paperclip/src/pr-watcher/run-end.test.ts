import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import {
  agentComment,
  agents,
  fakeGitHub,
  fakePaperclip,
  recording,
  restFacts,
  task,
} from "./fakes.test-helper.ts";
import { tick } from "./watch.ts";

/** One watcher pass over #4485, merged at 20:48 with a green `ci-ok`, with these comments (by its author unless named). */
async function afterMerge(...bodies: readonly (readonly [string, string, string?])[]) {
  const comments = bodies.map(([at, body, by]) => agentComment(by ?? agents.priya, at, body));
  const paperclip = fakePaperclip([task(4485, agents.priya)], { "task-4485": comments });
  const summary = await tick({
    paperclip: paperclip.paperclip,
    facts: restFacts(fakeGitHub(recording("merged-green")).get),
    discover: paperclip.discover,
    dryRun: false,
    log: () => undefined,
    now: new Date("2026-11-21T22:00:00Z"),
  });
  return { summary, paperclip };
}

verifies("paperclip.pr-watcher-run-end-line", () => {
  test("keeps the hold line when the author's run ends after it (HAL-22581)", async () => {
    const { summary, paperclip } = await afterMerge(
      ["2026-11-21T21:00:00Z", "First PR is in.\n\nPR watcher: more PRs to come"],
      ["2026-11-21T21:10:00Z", "cancelled"],
    );
    expect(summary.woken).toBe(0);
    expect(summary.done).toBe(0);
    expect(paperclip.done).toEqual([]);
  });

  test("closes the task when the only comment after the merge is the author's run-end line (HAL-22581)", async () => {
    const { summary, paperclip } = await afterMerge([
      "2026-11-21T21:10:00Z",
      "ACP agent reported a terminal limit failure.",
    ]);
    expect(summary.woken).toBe(0);
    expect(paperclip.done).toEqual(["task-4485"]);
  });

  test("closes the task when the only comment after the merge is a reviewer's run-end line (HAL-22581)", async () => {
    const { summary, paperclip } = await afterMerge([
      "2026-11-21T21:10:00Z",
      "cancelled",
      agents.nora,
    ]);
    expect(summary.woken).toBe(0);
    expect(paperclip.done).toEqual(["task-4485"]);
  });
});
