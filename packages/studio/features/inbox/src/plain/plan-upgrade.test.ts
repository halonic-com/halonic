import { type PlanUnitStop, planStopOf } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { planStop } from "../plan-limit.test-helper.ts";
import { planChanged, upgradeAddress } from "./plan-upgrade.ts";

const plansUrl = "https://account.acme.example/prod_acme/plans?from=app";

/** The stop the Studio reads from `code` with `canUpgrade` true and `detail` on top. */
function stopOf(code: string, detail: Readonly<Record<string, string>> = {}) {
  const stop = planStopOf(planStop(code, { canUpgrade: "true", ...detail }));
  if (stop === undefined) throw new Error(`expected a stop for ${code}`);
  return stop;
}

/** A unit's stop at `code`, recording the plan `planName`. */
function unitStop(planName: string | undefined): PlanUnitStop {
  const stop = stopOf("plan.cost", planName === undefined ? {} : { planName });
  if (stop.kind !== "unit") throw new Error("expected a unit stop");
  if (planName !== undefined) return stop;
  const { planName: _recorded, ...withoutName } = stop;
  return withoutName;
}

verifies("inbox.plan-limit-upgrade", () => {
  describe("the table of units", () => {
    it("adds for=cost at plan.cost", () => {
      expect(upgradeAddress(plansUrl, stopOf("plan.cost"))).toBe(`${plansUrl}&for=cost`);
    });

    it("adds for=harnessMinutes at plan.harnessMinutes", () => {
      const stop = stopOf("plan.harnessMinutes", {
        unit: "harnessMinutes",
        used: "60",
        limit: "60",
      });
      expect(upgradeAddress(plansUrl, stop)).toBe(`${plansUrl}&for=harnessMinutes`);
    });

    it("opens Choose a plan with no for at plan.concurrency", () => {
      const stop = planStopOf({
        kind: "limit_reached",
        code: "plan.concurrency",
        detail: { running: "2", limit: "2", cap: "scope" },
      });
      expect(stop === undefined ? "no stop" : upgradeAddress(plansUrl, stop)).toBe(plansUrl);
    });

    it("gives no address for a unit not in the table", () => {
      const stop = stopOf("plan.tokens", { unit: "tokens", used: "100", limit: "100" });
      expect(stop.kind).toBe("unit");
      expect(upgradeAddress(plansUrl, stop)).toBeUndefined();
    });
  });

  describe("the address", () => {
    it("keeps nothing of the stop's detail: no plan id, plan name or address", () => {
      const stop = stopOf("plan.harnessMinutes", {
        unit: "harnessMinutes",
        used: "60",
        limit: "60",
        planId: "https://evil.example/?for=cost",
        planName: "https://evil.example/plans",
        for: "cost",
        plansUrl: "https://evil.example/plans",
      });
      expect(upgradeAddress(plansUrl, stop)).toBe(`${plansUrl}&for=harnessMinutes`);
    });

    it("gives none where no bigger plan raises the limit", () => {
      expect(
        upgradeAddress(plansUrl, stopOf("plan.cost", { canUpgrade: "false" })),
      ).toBeUndefined();
      expect(upgradeAddress(plansUrl, stopOf("plan.member.cost"))).toBeUndefined();
      const memberCap = planStopOf({
        kind: "limit_reached",
        code: "plan.concurrency",
        detail: { running: "1", limit: "1", cap: "member" },
      });
      expect(
        memberCap === undefined ? "no stop" : upgradeAddress(plansUrl, memberCap),
      ).toBeUndefined();
    });

    it("gives none when plansUrl isn't an address", () => {
      expect(upgradeAddress("not an address", stopOf("plan.cost"))).toBeUndefined();
    });
  });

  describe("after an upgrade", () => {
    it("tells a plan changed since the stop only when both names are there", () => {
      expect(planChanged("Pro", unitStop("Starter"))).toBe(true);
      expect(planChanged("Starter", unitStop("Starter"))).toBe(false);
      expect(planChanged(null, unitStop("Starter"))).toBe(false);
      expect(planChanged(undefined, unitStop("Starter"))).toBe(false);
      expect(planChanged("Pro", unitStop(undefined))).toBe(false);
    });
  });
});
