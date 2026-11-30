// @vitest-environment jsdom
import type { RunFailureCause } from "@halonicjs/events";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { inboxItems, type WaitItem } from "../inbox-items.ts";
import { planStop, runAtLimit } from "../plan-limit.test-helper.ts";
import { renderWithUpdate, unmountAll } from "../test-support/render.tsx";
import { PlanLimitCard } from "./plan-limit-card.tsx";
import type { PlanAccount } from "./use-plan-account.tsx";
import { button, press } from "./wait-card.test-helper.tsx";

afterEach(unmountAll);

const plansUrl = "https://account.acme.example/prod_acme/plans?from=app";

/** A run at `plan.harnessMinutes` that a bigger plan raises, with `detail` on top. */
function harnessStop(detail: Readonly<Record<string, string>> = {}): RunFailureCause {
  return planStop("plan.harnessMinutes", {
    unit: "harnessMinutes",
    used: "60",
    limit: "60",
    canUpgrade: "true",
    ...detail,
  });
}

/** Renders the card for a run waiting at `limit`, on Acme's account on `plan`. */
function openCard(limit: RunFailureCause, plan: string | null = "Starter") {
  const [item] = inboxItems([runAtLimit("r51", limit)]);
  if (item?.kind !== "wait" || item.limit === undefined) throw new Error("expected a limit item");
  const limitItem: WaitItem & { readonly limit: NonNullable<WaitItem["limit"]> } = {
    ...item,
    limit: item.limit,
  };
  const opened: string[] = [];
  const account: PlanAccount = {
    plan,
    planUrl: "https://account.acme.example/prod_acme#plan",
    plansUrl,
    open: (address) => opened.push(address),
  };
  const { container: root } = renderWithUpdate(
    <PlanLimitCard
      item={limitItem}
      decisions={{ answer: async () => runAtLimit() }}
      account={account}
      next={null}
      now={() => new Date("2026-11-10T10:43:00.000Z")}
    />,
  );
  return { root, opened };
}

/** The card's button that reads `name`, or `undefined`. */
function maybeButton(root: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll("button")].find((each) => each.textContent?.includes(name));
}

verifies("inbox.plan-limit-upgrade", () => {
  describe("Upgrade", () => {
    it("opens exactly Choose a plan for agent time at plan.harnessMinutes", async () => {
      const { root, opened } = openCard(harnessStop());
      await press(button(root, "Upgrade"));
      expect(opened).toEqual([`${plansUrl}&for=harnessMinutes`]);
    });

    it("opens the same address whatever URL or plan id the run's stop carries", async () => {
      const { root, opened } = openCard(
        harnessStop({ planId: "https://evil.example/", planVersion: "https://evil.example/v" }),
      );
      await press(button(root, "Upgrade"));
      expect(opened).toEqual([`${plansUrl}&for=harnessMinutes`]);
    });

    it("isn't there for a unit not in the table", () => {
      const { root } = openCard(
        planStop("plan.tokens", { unit: "tokens", used: "9", limit: "9", canUpgrade: "true" }),
      );
      expect(button(root, "Continue the run")).toBeDefined();
      expect(maybeButton(root, "Upgrade")).toBeUndefined();
    });

    it("isn't there when no bigger plan raises the limit", () => {
      const { root } = openCard(harnessStop({ canUpgrade: "false" }));
      expect(maybeButton(root, "Upgrade")).toBeUndefined();
      expect(button(root, "See usage")).toBeDefined();
    });
  });

  describe("after an upgrade", () => {
    it("reads Ready to continue once the plan is no longer the one the run stopped on", () => {
      const { root } = openCard(harnessStop(), "Pro");
      expect(root.querySelector("h2")?.textContent).toBe("Ready to continue");
      expect(root.textContent).toContain(
        "You can continue this run now · Your new plan has room for it.",
      );
      expect(button(root, "Continue the run")).toBeDefined();
      expect(maybeButton(root, "Upgrade")).toBeUndefined();
    });

    it("reads as the stop while the plan is the same", () => {
      const { root } = openCard(harnessStop(), "Starter");
      expect(root.querySelector("h2")?.textContent).not.toBe("Ready to continue");
      expect(root.textContent).not.toContain("Your new plan has room for it.");
    });
  });
});
