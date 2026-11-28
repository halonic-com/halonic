// @vitest-environment jsdom
import { shippedCatalog as catalog } from "@halonicjs/action-catalog";
import type { InboxActionRequest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { reviewActionItem } from "../review/action-item-review.ts";
import type { StepOutcome, StepperView } from "../stepper-view.ts";
import { acmeSource, actionItem } from "../test-support/acme-catalog.test-helper.ts";
import { recordingActions, withOutcomes } from "../test-support/acme-requests.test-helper.ts";
import { allowsAcme } from "../test-support/acme-run.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { ActionStepper } from "./action-stepper.tsx";

afterEach(unmountAll);

/** Set the secret `DEPLOY_TOKEN` on `acme/app`. */
const request: InboxActionRequest = {
  definition: "github.set-actions-secret",
  version: 1,
  parameters: { owner: "acme", repo: "app", name: "DEPLOY_TOKEN" },
  expires: "2026-11-27T12:00:00.000Z",
};

const unchanged = "It hasn't changed since this stepper opened.";

/** The shipped secret request as the desktop app shows it once the user has signed in. */
function secretRequest(outcomes: readonly StepOutcome[] = []): StepperView {
  const now = new Date("2026-11-27T09:00:00.000Z");
  const review = reviewActionItem(actionItem(request), acmeSource, {
    catalog,
    policy: allowsAcme,
    now,
  });
  if (review.kind !== "stepper") throw new Error(`unreadable: ${review.reasons.join("; ")}`);
  const ready: StepperView = { ...review.view, account: "acme-dev", stage: { kind: "ready" } };
  return withOutcomes(ready, outcomes);
}

/** The steps' own items, not the lists inside them. */
function steps(root: HTMLElement): HTMLElement[] {
  const heading = [...root.querySelectorAll("h3")].find((h) => h.textContent === "Steps");
  const list = heading?.parentElement?.querySelector("ol");
  return [...(list?.children ?? [])] as HTMLElement[];
}

/** The buttons of a step's **Do it by hand**, or `undefined` when the step has no such guide. */
function byHand(step: HTMLElement | undefined): string[] | undefined {
  const guide = step?.querySelector("details");
  if (guide === null || guide === undefined) return undefined;
  if (!guide.querySelector("summary")?.textContent?.startsWith("Do it by hand")) return undefined;
  return [...guide.querySelectorAll("button")].map((button) => button.textContent ?? "");
}

verifies("action-steppers.changed-check-gate", () => {
  describe("the check of github.set-actions-secret@1, which Halonic has to read on GitHub", () => {
    it("offers no Do it by hand and no Mark done by hand, while step 1 keeps both", () => {
      const root = render(<ActionStepper view={secretRequest()} actions={recordingActions()} />);
      const [guided, check] = steps(root);
      expect(byHand(guided)).toEqual(["Open the page", "Mark done by hand"]);
      expect(byHand(check)).toBeUndefined();
      expect(check?.textContent).not.toContain("Mark done by hand");
    });

    it("still offers neither once the check has failed, and shows why it failed", () => {
      const view = secretRequest([
        { kind: "by-hand", checked: null },
        { kind: "failed", message: unchanged },
      ]);
      const root = render(<ActionStepper view={view} actions={recordingActions()} />);
      const check = steps(root)[1];
      expect(check?.querySelector("details")).toBeNull();
      expect(check?.textContent).toContain(unchanged);
      const buttons = [...root.querySelectorAll("button")].map((button) => button.textContent);
      expect(buttons.filter((name) => name?.startsWith("Mark done"))).toEqual([]);
    });
  });
});
