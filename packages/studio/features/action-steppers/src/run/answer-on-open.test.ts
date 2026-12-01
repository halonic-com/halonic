import type { AnswerResult, InboxAnswer, InboxItemState } from "@halonicjs/ports";
import { createActionSteps } from "@halonicjs/studio-services";
import { FakeActionRecords, FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { reviewActionItem } from "../review/action-item-review.ts";
import { acmeSource, actionItem } from "../test-support/acme-catalog.test-helper.ts";
import {
  acmeRunCatalog,
  acmeRunRoutes,
  allowsAcme,
  variableRequest,
} from "../test-support/acme-run.test-helper.ts";
import { StepperRun } from "./stepper-run.ts";

const request = "paperclip:acme/item-1";
const at = new Date("2026-11-25T09:00:00.000Z");
const variablesPage = "https://github.com/acme/app/settings/variables/actions";
const refused = new Error("The answer was refused: bad-answer");

/** The answer a request owes once both steps of the variable request are done. */
const succeeded: InboxAnswer = {
  kind: "action-result",
  outcome: "succeeded",
  steps: [
    { step: 1, outcome: "succeeded", status: 201, kept: { name: "ACME_MODE" } },
    { step: 2, outcome: "succeeded", byHand: true },
  ],
};

/**
 * The `acme/app` variable request, signed in, with every step recorded as done and no answer sent:
 * the source refused the answer after the last step, and the card closed. `source.refuses` says
 * whether it still does; `open` opens the request in a new stepper, as a later window does, with
 * the state the item has by then. `asked` counts every answer put to the source, refused or not.
 */
async function doneButUnanswered() {
  const fake = new FakeActionSender({
    routes: acmeRunRoutes,
    answer: () => ({ status: 201, fields: { name: "ACME_MODE", value: "on" } }),
    signInAs: { github: "acme-dev" },
  });
  const sender = Object.assign(fake, { cancelSignIn: () => Promise.resolve() });
  const records = new FakeActionRecords();
  const steps = createActionSteps({ sender, records, now: () => at });
  await fake.signIn("github");
  const source = { refuses: true };
  const answers: InboxAnswer[] = [];
  const asked = { count: 0 };
  const answer = (sent: InboxAnswer): Promise<AnswerResult> => {
    asked.count += 1;
    if (source.refuses) return Promise.resolve({ outcome: "refused", reason: "bad-answer" });
    answers.push(sent);
    return Promise.resolve({ outcome: "answered", answeredAt: at.toISOString() });
  };
  const openItem = actionItem(variableRequest);
  const context = { catalog: acmeRunCatalog, policy: allowsAcme };
  /** A new stepper over the same record, not opened yet. */
  const stepper = (state: InboxItemState): StepperRun => {
    const item = { ...openItem, state };
    const review = reviewActionItem(item, acmeSource, { ...context, now: at });
    if (review.kind !== "stepper") throw new Error(`unreadable: ${review.reasons.join("; ")}`);
    return new StepperRun(review.view, {
      ...context,
      item,
      source: acmeSource,
      steps,
      answer,
      now: () => at,
    });
  };
  /** Opens a stepper the way the card does: a failure of `open` is kept for the card's line. */
  const open = async (state: InboxItemState = { kind: "open" }): Promise<StepperRun> => {
    const run = stepper(state);
    await run.open().catch((error: unknown) => run.fail(error));
    return run;
  };
  const first = await open();
  first.actions.runStep(1);
  await first.idle();
  first.actions.openPage(variablesPage);
  await first.idle();
  first.actions.confirmBrowserStep(2, undefined);
  await first.idle();
  expect(first.failure).toEqual(refused);
  await first.close();
  return { fake, records, answers, asked, source, open };
}

verifies("action-steppers.shell-run", () => {
  describe("a request opened again with every step done and no answer sent", () => {
    it("answers the Inbox item once, as succeeded, and records the end", async () => {
      const { fake, records, answers, source, open } = await doneButUnanswered();
      expect((await records.read(request)).at(-1)?.type).not.toBe("action.finished");
      source.refuses = false;
      const run = await open();
      expect(answers).toEqual([succeeded]);
      expect(run.failure).toBeUndefined();
      expect(run.current().stage).toEqual({ kind: "finished" });
      expect((await records.read(request)).at(-1)).toMatchObject({
        type: "action.finished",
        outcome: "succeeded",
      });
      // Nothing runs again for it, and a later window sends no second answer.
      expect(fake.sent).toHaveLength(1);
      expect((await open()).current().stage).toEqual({ kind: "finished" });
      expect(answers).toHaveLength(1);
    });

    it("keeps the refusal on the card when the answer is refused again, and Try again sends it", async () => {
      const { records, answers, source, open } = await doneButUnanswered();
      const run = await open();
      expect(run.failure).toEqual(refused);
      expect(run.current().stage).toEqual({ kind: "ready" });
      expect(answers).toEqual([]);
      expect((await records.read(request)).at(-1)?.type).not.toBe("action.finished");
      source.refuses = false;
      run.retry();
      await run.idle();
      expect(run.failure).toBeUndefined();
      expect(answers).toEqual([succeeded]);
      expect(run.current().stage).toEqual({ kind: "finished" });
    });

    it("answers it without a new sign-in when the user has signed out since", async () => {
      const { fake, answers, source, open } = await doneButUnanswered();
      await fake.signOut("github");
      source.refuses = false;
      const run = await open();
      expect(answers).toEqual([succeeded]);
      expect(run.current().stage).toEqual({ kind: "finished" });
    });

    it.each<[string, InboxItemState]>([
      [
        "answered elsewhere",
        {
          kind: "answered",
          by: { kind: "person", name: "Acme admin" },
          answer: { kind: "action-result", outcome: "declined", steps: [] },
          answeredAt: at.toISOString(),
        },
      ],
      ["closed by the agent", { kind: "closed", reason: "cancelled", closedAt: at.toISOString() }],
    ])("sends no answer for an item %s since", async (_name, state) => {
      const { records, answers, asked, source, open } = await doneButUnanswered();
      const askedBefore = asked.count;
      source.refuses = false;
      const run = await open(state);
      // The item has its answer or its end already: the owed one isn't sent on top of it.
      expect(asked.count).toBe(askedBefore);
      expect(answers).toEqual([]);
      expect(run.failure).toBeUndefined();
      expect(run.current().stage.kind).not.toBe("finished");
      expect((await records.read(request)).at(-1)?.type).not.toBe("action.finished");
    });
  });
});
