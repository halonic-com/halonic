import type { StepperRequest } from "@halonicjs/action-steppers";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { pinned, requestDocument, stepperCatalog } from "./stepper-fixtures.test-helper.ts";
import { renderStepperResult } from "./stepper-result.ts";

const request: StepperRequest = {
  format: "halonic.stepper-request/1",
  title: "Run the acme migration on my server",
  reason: "The migration needs the server's own database.",
  blocks: [
    {
      kind: "server-session",
      task: "HAL-1234",
      steps: ["Run the acme migration."],
      doneWhen: "The migration reports no pending steps.",
    },
  ],
};

const at = new Date("2026-11-27T09:30:00.000Z");

verifies("paperclip-client.stepper-result-server-session", () => {
  describe("a succeeded server-session block", () => {
    const result = renderStepperResult({
      request,
      revision: pinned,
      answer: {
        kind: "action-result",
        outcome: "succeeded",
        steps: [{ step: 1, outcome: "succeeded" }],
      },
      catalog: stepperCatalog,
      at,
    });

    it("reads as the session it started in the stepper-result document", () => {
      expect(result.document).toContain(
        "| 1 | server session `HAL-1234` | Started a server session on 27 Nov 2026 for HAL-1234 | 2026-11-27 09:30 UTC |",
      );
    });

    it("says the same in the summary comment", () => {
      expect(result.summary).toBe(
        "Started a server session on 27 Nov 2026 for HAL-1234. The document `stepper-result` on this task has each block's result.",
      );
    });
  });

  it("keeps the failure and the plain summary when the session didn't start", () => {
    const result = renderStepperResult({
      request,
      revision: pinned,
      answer: {
        kind: "action-result",
        outcome: "failed",
        steps: [{ step: 1, outcome: "failed", failure: "refused" }],
      },
      catalog: stepperCatalog,
      at,
    });
    expect(result.document).toContain("| 1 | server session `HAL-1234` | failed (refused) |");
    expect(result.summary).toBe(
      "The stepper failed in Halonic: 0 of 1 blocks done. The document `stepper-result` on this task has each block's result.",
    );
  });
});

verifies("paperclip-client.stepper-requests", () => {
  describe("a gate that stopped after a check kept fields", () => {
    const stopped = renderStepperResult({
      request: requestDocument as StepperRequest,
      revision: pinned,
      answer: {
        kind: "action-result",
        outcome: "failed",
        steps: [
          {
            step: 1,
            outcome: "succeeded",
            status: 200,
            kept: { content: "203.0.113.7", page: "https://acme.example/records/7" },
          },
          {
            step: 2,
            outcome: "failed",
            failure: "state-changed",
            error: { untrusted: true, text: "content is 203.0.113.7" },
          },
        ],
      },
      catalog: stepperCatalog,
      at,
    });
    const written = `${stopped.document}\n${stopped.summary}`;

    it("writes no kept value in the stepper-result document or the summary comment", () => {
      expect(written).not.toContain("203.0.113.7");
      expect(written).not.toContain("acme.example");
      expect(written).not.toContain("content");
    });

    it("says only that the check ran and why the gate stopped", () => {
      expect(stopped.document).toContain("| 1 | `github.set-variable@1` | done |");
      expect(stopped.document).toContain("| 2 | `github.set-secret@1` | failed (state-changed) |");
      expect(stopped.document).toContain(
        "| 3 | page `https://github.com/acme/app/settings/variables/actions` | not reached |",
      );
    });
  });

  it("still writes the kept values when no gate stopped", () => {
    const passed = renderStepperResult({
      request: requestDocument as StepperRequest,
      revision: pinned,
      answer: {
        kind: "action-result",
        outcome: "failed",
        steps: [
          { step: 1, outcome: "succeeded", status: 200, kept: { content: "203.0.113.7" } },
          { step: 2, outcome: "failed", failure: "refused" },
        ],
      },
      catalog: stepperCatalog,
      at,
    });
    expect(passed.document).toContain(
      "| 1 | `github.set-variable@1` | done: content: `203.0.113.7` |",
    );
  });
});
