import { shippedCatalog as catalog } from "@halonicjs/action-catalog";
import { routesOf } from "@halonicjs/action-steppers";
import {
  type AnswerResult,
  checkActionResultAnswer,
  type InboxActionRequest,
  type InboxAnswer,
} from "@halonicjs/ports";
import { createActionSteps } from "@halonicjs/studio-services";
import { FakeActionRecords, FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { reviewActionItem } from "../review/action-item-review.ts";
import { acmeSource, actionItem } from "../test-support/acme-catalog.test-helper.ts";
import { allowsAcme } from "../test-support/acme-run.test-helper.ts";
import { StepperRun } from "./stepper-run.ts";

const definition = catalog.definition("github.configure-environment", 1);
if (definition === undefined) throw new Error("github.configure-environment@1 isn't shipped");
/** The routes the shell compiles for the shipped definition: a check, a page, the same check again. */
const routes = routesOf(definition);

const pageOpenedAt = new Date("2026-11-27T09:00:00.000Z");
const checkedAt = new Date("2026-11-27T09:05:00.000Z");
const savedBefore = "2026-11-20T08:00:00Z";
const savedAt = "2026-11-27T09:03:41Z";
const environmentsPage = "https://github.com/acme/app/settings/environments";
const protectedOnly = "deployment_branch_policy.protected_branches";
const customPolicies = "deployment_branch_policy.custom_branch_policies";

/**
 * Let `production` of `acme/app` deploy from protected branches only, from a requester who saw it
 * deploy from any branch: the very field the guided step changes and the last check reads again.
 */
const request: InboxActionRequest = {
  definition: "github.configure-environment",
  version: 1,
  parameters: {
    owner: "acme",
    repo: "app",
    environment: "production",
    reviewer: "acme-lead",
    wait_timer: 10,
    branches: "Protected branches only",
  },
  expect: { [protectedOnly]: false },
  expires: "2026-11-27T12:00:00.000Z",
};

/** The environment as GitHub answers it: `protectedBranches` today, last saved at `updatedAt`. */
function environment(protectedBranches: boolean, updatedAt: string) {
  return {
    name: "production",
    can_admins_bypass: true,
    deployment_branch_policy: {
      protected_branches: protectedBranches,
      custom_branch_policies: false,
    },
    updated_at: updatedAt,
  };
}

/**
 * A signed-in stepper for the request over a stand-in GitHub whose environment deploys from
 * protected branches only when `protectedBefore` is true, and from then on once `save()` is called,
 * as the user's own save on GitHub's page does. Its answers go through the provider's own check.
 */
async function runOf(protectedBefore: boolean) {
  let clock = pageOpenedAt;
  let saved = false;
  const fake = new FakeActionSender({
    routes,
    answer: () => ({
      status: 200,
      fields: saved ? environment(true, savedAt) : environment(protectedBefore, savedBefore),
    }),
    signInAs: { github: "acme-dev" },
  });
  const sender = Object.assign(fake, { cancelSignIn: () => Promise.resolve() });
  const records = new FakeActionRecords();
  const steps = createActionSteps({ sender, records, now: () => clock });
  await fake.signIn("github");
  const answers: InboxAnswer[] = [];
  const answer = (sent: InboxAnswer): Promise<AnswerResult> => {
    if (!checkActionResultAnswer(sent).ok) {
      return Promise.resolve({ outcome: "refused", reason: "bad-answer" });
    }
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
  /** The user saves the rules on GitHub's page and comes back five minutes later. */
  const save = () => {
    saved = true;
    clock = checkedAt;
  };
  return { fake, records, answers, open, save };
}

/** Runs the first check, opens GitHub's page, saves there, says it's done and runs the last check. */
async function runToTheEnd(run: StepperRun, save: () => void): Promise<void> {
  run.actions.runStep(1);
  await run.idle();
  run.actions.openPage(environmentsPage);
  await run.idle();
  save();
  run.actions.confirmBrowserStep(2, undefined);
  await run.idle();
  run.actions.runStep(3);
  await run.idle();
}

verifies("action-steppers.expect-stop", () => {
  describe("a check after the last change that reads a field the request's expect names", () => {
    it("ends succeeded with every kept value when the user made the change that was asked for", async () => {
      const { fake, records, answers, open, save } = await runOf(false);
      const run = await open();
      await runToTheEnd(run, save);
      expect(fake.opened).toEqual([environmentsPage]);
      expect(fake.sent.map((call) => call.method)).toEqual(["GET", "GET"]);
      expect(run.current().stage).toEqual({ kind: "finished" });
      expect(run.current().steps.map((step) => step.outcome)).toEqual([
        { kind: "succeeded" },
        { kind: "succeeded" },
        { kind: "succeeded" },
      ]);
      expect(answers).toEqual([
        {
          kind: "action-result",
          outcome: "succeeded",
          steps: [
            {
              step: 1,
              outcome: "succeeded",
              status: 200,
              kept: {
                name: "production",
                can_admins_bypass: true,
                [protectedOnly]: false,
                [customPolicies]: false,
              },
            },
            { step: 2, outcome: "succeeded", byHand: true },
            {
              step: 3,
              outcome: "succeeded",
              status: 200,
              kept: {
                name: "production",
                can_admins_bypass: true,
                [protectedOnly]: true,
                [customPolicies]: false,
                updated_at: savedAt,
              },
            },
          ],
        },
      ]);
      expect((await records.read("paperclip:acme/item-1")).at(-1)).toMatchObject({
        type: "action.finished",
        outcome: "succeeded",
      });
    });

    it("shows the request as finished, not changed, when it is opened again", async () => {
      const { answers, open, save } = await runOf(false);
      await runToTheEnd(await open(), save);
      const again = await open();
      expect(again.current().stage).toEqual({ kind: "finished" });
      expect(answers).toHaveLength(1);
    });

    it("still stops before the page opens when the first check reads another state", async () => {
      const { fake, answers, open } = await runOf(true);
      const run = await open();
      run.actions.runStep(1);
      await run.idle();
      run.actions.openPage(environmentsPage);
      await run.idle();
      expect(fake.opened).toEqual([]);
      expect(run.current().stage).toEqual({
        kind: "changed",
        // The sentence shortens a long name; the change under it names the field in full.
        message: 'This changed since the request: "deployment_branch_policy.protected_bran…".',
        changes: [{ name: protectedOnly, expected: false, current: true }],
      });
      expect(answers).toEqual([
        {
          kind: "action-result",
          outcome: "failed",
          steps: [
            { step: 1, outcome: "succeeded", status: 200 },
            { step: 2, outcome: "failed", failure: "state-changed" },
          ],
        },
      ]);
    });
  });
});
