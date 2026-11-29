import type { AnswerResult, InboxAnswer } from "@halonicjs/ports";
import { createActionSteps } from "@halonicjs/studio-services";
import { FakeActionRecords, FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { reviewActionItem } from "../review/action-item-review.ts";
import { acmeSource, actionItem } from "../test-support/acme-catalog.test-helper.ts";
import {
  accessPage,
  guidedCheckCallCatalog as catalog,
  guidedCheckCallRequest,
  guidedCheckCallRoutes,
  guidedCheckPageRequest,
  settingsPage,
} from "../test-support/acme-guided-check-call.test-helper.ts";
import { allowsAcme } from "../test-support/acme-run.test-helper.ts";
import { byHandMessage, notJudgedMessage } from "./changed-after-start.ts";
import { StepperRun } from "./stepper-run.ts";

const pageOpenedAt = new Date("2026-11-27T09:00:00.000Z");
const checkedAt = new Date("2026-11-27T09:05:00.000Z");
const savedBefore = "2026-11-26T18:30:05Z";
const savedAfter = "2026-11-27T09:03:41Z";
const unchanged = "It hasn't changed since this stepper opened.";

/** A signed-in stepper for `request`, whose check reads `saved.at` from GitHub. */
async function runOf(savedAt: string, request = guidedCheckCallRequest) {
  let clock = pageOpenedAt;
  const saved = { at: savedAt };
  const fake = new FakeActionSender({
    routes: guidedCheckCallRoutes,
    answer: (call) =>
      call.method === "GET"
        ? { status: 200, fields: { updated_at: saved.at } }
        : { status: 200, fields: {} },
    signInAs: { github: "acme-dev" },
    user: { confirms: true, secret: () => "" },
  });
  const sender = Object.assign(fake, { cancelSignIn: () => Promise.resolve() });
  const records = new FakeActionRecords();
  const steps = createActionSteps({ sender, records, now: () => clock });
  await fake.signIn("github");
  const answers: InboxAnswer[] = [];
  const answer = (sent: InboxAnswer): Promise<AnswerResult> => {
    answers.push(sent);
    return Promise.resolve({ outcome: "answered", answeredAt: clock.toISOString() });
  };
  const item = actionItem(request);
  /** Opens the request in a new stepper over the same record, as a later window does. */
  const open = async (): Promise<StepperRun> => {
    const review = reviewActionItem(item, acmeSource, { catalog, policy: allowsAcme, now: clock });
    if (review.kind !== "stepper") throw new Error(`unreadable: ${review.reasons.join("; ")}`);
    const opened = new StepperRun(review.view, {
      item,
      source: acmeSource,
      catalog,
      policy: allowsAcme,
      steps,
      answer,
      now: () => clock,
    });
    await opened.open();
    return opened;
  };
  const run = await open();
  /** Opens GitHub's page at 09:00 and says it's done at 09:05. */
  const save = async (): Promise<void> => {
    run.actions.openPage(settingsPage);
    await run.idle();
    clock = checkedAt;
    run.actions.confirmBrowserStep(1, undefined);
    await run.idle();
  };
  return { fake, steps, answers, run, saved, save, open };
}

/** Asks for step `number` and waits until the stepper has answered. */
async function runStep(run: StepperRun, number: number): Promise<void> {
  run.actions.runStep(number);
  await run.idle();
}

const methods = (sent: readonly { method: string }[]) => sent.map((call) => call.method);

verifies("action-steppers.changed-check-gate", () => {
  describe("a call after a check that names changedAfterStart", () => {
    it("isn't sent before the check has run, and says to run the check first", async () => {
      const { fake, run, save } = await runOf(savedAfter);
      await save();
      await runStep(run, 3);
      expect(fake.sent).toEqual([]);
      expect(String(run.failure)).toContain(notJudgedMessage);
      expect(run.current().steps[2]?.outcome).toEqual({ kind: "pending" });
    });

    it("isn't sent while the check is unchanged, and is sent once the check passes", async () => {
      const { fake, answers, run, saved, save } = await runOf(savedBefore);
      await save();
      await runStep(run, 2);
      await runStep(run, 3);
      expect(methods(fake.sent)).toEqual(["GET"]);
      expect(String(run.failure)).toContain(unchanged);
      expect(answers).toEqual([]);

      saved.at = savedAfter;
      await runStep(run, 2);
      await runStep(run, 3);
      expect(methods(fake.sent)).toEqual(["GET", "GET", "POST"]);
      expect(run.failure).toBeUndefined();
      expect(run.current().stage).toEqual({ kind: "finished" });
      expect(answers).toMatchObject([{ kind: "action-result", outcome: "succeeded" }]);
    });

    it("isn't sent after the check was marked done by hand", async () => {
      const { fake, run, save } = await runOf(savedAfter);
      await save();
      run.actions.markDoneByHand(2);
      await run.idle();
      await runStep(run, 3);
      expect(fake.sent).toEqual([]);
      expect(String(run.failure)).toContain(byHandMessage);
    });

    it("isn't sent after the check was recorded as skipped, which read nothing", async () => {
      const { fake, steps, run, save } = await runOf(savedAfter);
      await save();
      await steps.skipStep(run.request, 2);
      await runStep(run, 3);
      expect(fake.sent).toEqual([]);
      expect(String(run.failure)).toContain(notJudgedMessage);
    });

    it("is refused the same way when the request is opened again", async () => {
      const { fake, run, save, open } = await runOf(savedBefore);
      await save();
      await runStep(run, 2);
      const again = await open();
      await runStep(again, 3);
      expect(methods(fake.sent)).toEqual(["GET"]);
      expect(String(again.failure)).toContain(unchanged);
    });
  });
});

verifies("action-steppers.changed-check-gate", () => {
  describe("a guided step after a check that names changedAfterStart", () => {
    it("doesn't open its page from Do it by hand while the check is unchanged", async () => {
      const { fake, run, saved, save } = await runOf(savedBefore, guidedCheckPageRequest);
      await save();
      await runStep(run, 2);
      run.actions.openPage(accessPage);
      await run.idle();
      expect(fake.opened).toEqual([settingsPage]);
      expect(String(run.failure)).toContain(unchanged);
      expect(run.current().steps[2]?.outcome).toEqual({ kind: "pending" });

      saved.at = savedAfter;
      await runStep(run, 2);
      run.actions.openPage(accessPage);
      await run.idle();
      expect(fake.opened).toEqual([settingsPage, accessPage]);
      expect(run.failure).toBeUndefined();
    });
  });
});
