import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { headChanges, redKinds } from "./causes.ts";
import type { PullHistory } from "./history.ts";

const exitLine = { title: "", message: "Process completed with exit code 1." };
const guard = "Requirements and the requirement guard (merge base's copy)";

/** A pull request ready at 10:00 on head a…, merged at 14:00; tests add the rest. */
function pull(overrides: Partial<PullHistory>): PullHistory {
  return {
    number: 7,
    fastTrack: false,
    createdAt: "2026-11-23T09:50:00Z",
    readyAt: "2026-11-23T10:00:00Z",
    mergedAt: "2026-11-23T14:00:00Z",
    heads: [{ sha: "a".repeat(40), at: "2026-11-23T09:55:00Z", forced: false }],
    runs: [],
    approvals: [],
    changeRequests: [],
    queue: [],
    ...overrides,
  };
}

const run = (
  head: string,
  createdAt: string,
  completedAt: string | null,
  conclusion: string | null,
) => ({
  head: head.repeat(40),
  createdAt,
  completedAt,
  conclusion,
  redKinds: conclusion === "failure" ? (["build"] as const) : [],
});

verifies("paperclip.merge-control-backtest", () => {
  describe("redKinds", () => {
    test("an unsigned decision note is its own kind, the runner's exit lines and ci-ok left out", () => {
      const kinds = redKinds([
        {
          name: guard,
          annotations: [
            exitLine,
            {
              title: "requirement-guard",
              message:
                'The active requirement "kit.list" was edited. decisions/acme/HAL-1-x.md covers it, but its approval isn\'t verified: the note has no signature line; ask the approver to sign it.',
            },
          ],
        },
        {
          name: "ci-ok",
          annotations: [{ title: "", message: "2 required job(s) failed or were cancelled." }],
        },
      ]);
      expect(kinds).toEqual(["unsigned-note"]);
    });

    test("names the guard's other causes and a failing build shard", () => {
      expect(
        redKinds([
          {
            name: guard,
            annotations: [
              {
                title: "trace",
                message: 'verifies("acme.gone") names a requirement that doesn\'t exist',
              },
              {
                title: "",
                message: 'The sentence must have an EARS shape: it starts with "The", "When"',
              },
            ],
          },
          { name: "Typecheck, lint, test, build (features-b)", annotations: [exitLine] },
        ]),
      ).toEqual(["unknown-requirement", "malformed-requirement", "build"]);
    });

    test("a job that says nothing it knows is other", () => {
      expect(redKinds([{ name: "Live cloud suites passed", annotations: [exitLine] }])).toEqual([
        "other",
      ]);
      expect(redKinds([])).toEqual(["other"]);
    });
  });

  describe("headChanges", () => {
    test("a rebase after approval, then a push after a queue removal for a conflict", () => {
      const changes = headChanges(
        pull({
          heads: [
            { sha: "a".repeat(40), at: "2026-11-23T09:55:00Z", forced: false },
            { sha: "b".repeat(40), at: "2026-11-23T11:00:00Z", forced: true },
            { sha: "c".repeat(40), at: "2026-11-23T12:30:00Z", forced: true },
          ],
          approvals: [{ at: "2026-11-23T10:30:00Z", head: "aaaaaaa" }],
          queue: [
            { at: "2026-11-23T11:30:00Z", kind: "added", reason: null },
            { at: "2026-11-23T12:00:00Z", kind: "removed", reason: "MERGE_CONFLICT" },
          ],
        }),
      );
      expect(changes.map((change) => [change.cause, change.waitMinutes])).toEqual([
        ["rebase-after-approval", 60],
        ["queue-conflict", 90],
      ]);
    });

    test("a red run names its kinds; a push over a running run and a plain rebase have their own causes", () => {
      const changes = headChanges(
        pull({
          heads: [
            { sha: "a".repeat(40), at: "2026-11-23T09:55:00Z", forced: false },
            { sha: "b".repeat(40), at: "2026-11-23T10:30:00Z", forced: false },
            { sha: "c".repeat(40), at: "2026-11-23T10:35:00Z", forced: false },
            { sha: "d".repeat(40), at: "2026-11-23T11:30:00Z", forced: true },
          ],
          runs: [
            run("a", "2026-11-23T09:55:00Z", "2026-11-23T10:10:00Z", "failure"),
            run("b", "2026-11-23T10:30:00Z", null, null),
            run("c", "2026-11-23T10:35:00Z", "2026-11-23T10:50:00Z", "success"),
          ],
        }),
      );
      expect(changes.map((change) => [change.cause, change.redKinds])).toEqual([
        ["commit-after-red", ["build"]],
        ["commit-while-running", []],
        ["rebase-before-approval", []],
      ]);
    });

    test("heads pushed before ready are not rounds", () => {
      const changes = headChanges(
        pull({
          heads: [
            { sha: "a".repeat(40), at: "2026-11-23T09:51:00Z", forced: false },
            { sha: "b".repeat(40), at: "2026-11-23T09:55:00Z", forced: true },
          ],
        }),
      );
      expect(changes).toEqual([]);
    });
  });
});
