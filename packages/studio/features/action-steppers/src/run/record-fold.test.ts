import type { ActionRecordEvent } from "@halonicjs/events";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { foldRecord, resultAnswer } from "./record-fold.ts";

const request = "paperclip:acme/item-1";
const at = "2026-11-25T09:00:00.000Z";
const day = "25 Nov 2026";

/** The origin address of an invented proxied DNS record, which only the user's own sign-in can read. */
const origin = "203.0.113.7";

/** A record whose check kept the origin address, and whose step 2 the service refused in its own words. */
const record: readonly ActionRecordEvent[] = [
  {
    type: "action.step.succeeded",
    request,
    at,
    step: 1,
    status: 200,
    kept: { content: origin, proxied: true },
  },
  {
    type: "action.step.failed",
    request,
    at,
    step: 2,
    failure: "service-error",
    status: 409,
    error: `A record with content ${origin} exists already.`,
  },
  { type: "action.step.succeeded", request, at, step: 3, kept: {} },
];

verifies("action-steppers.expect-stop", () => {
  describe("the answer of a request a gate stopped", () => {
    it("holds no kept value and none of the service's words, of any step", () => {
      const answer = resultAnswer(foldRecord(record), "failed", new Set(), day, [4]);

      expect(answer).toEqual({
        kind: "action-result",
        outcome: "failed",
        steps: [
          { step: 1, outcome: "succeeded", status: 200 },
          { step: 2, outcome: "failed", status: 409, failure: "service-error" },
          { step: 3, outcome: "succeeded", byHand: true },
          { step: 4, outcome: "failed", failure: "state-changed" },
        ],
      });
      expect(JSON.stringify(answer)).not.toContain(origin);
    });

    it("holds no 'set on' day of a secret step either", () => {
      const answer = resultAnswer(foldRecord(record), "failed", new Set([1]), day, [4]);

      expect(answer.steps[0]).toEqual({ step: 1, outcome: "succeeded", status: 200 });
    });

    it("holds none when the record itself says a step failed as state-changed", () => {
      const stopped: readonly ActionRecordEvent[] = [
        ...record,
        {
          type: "action.step.failed",
          request,
          at,
          step: 4,
          failure: "state-changed",
          status: 200,
          error: `The record points at ${origin} now.`,
        },
      ];

      const answer = resultAnswer(foldRecord(stopped), "failed", new Set(), day);

      expect(answer.steps.at(-1)).toEqual({
        step: 4,
        outcome: "failed",
        status: 200,
        failure: "state-changed",
      });
      expect(JSON.stringify(answer)).not.toContain(origin);
    });

    it("keeps each step's kept fields and the service's words when no gate stopped", () => {
      const answer = resultAnswer(foldRecord(record), "failed", new Set(), day);

      expect(answer.steps).toEqual([
        { step: 1, outcome: "succeeded", status: 200, kept: { content: origin, proxied: true } },
        {
          step: 2,
          outcome: "failed",
          status: 409,
          failure: "service-error",
          error: { untrusted: true, text: `A record with content ${origin} exists already.` },
        },
        { step: 3, outcome: "succeeded", byHand: true },
      ]);
    });
  });
});
