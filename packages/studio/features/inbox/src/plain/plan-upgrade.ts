// Where **Upgrade** goes from a run at a plan limit (`inbox.plan-limit-upgrade`): Choose a plan,
// at the address the computer built from the `account` claim, with `for` naming the limit so the
// plan that raises it is preselected. `for` is only ever a value from the table below, never the
// stop's own text, and nothing else from the run or its stop reaches the address.

import type { PlanStop, PlanUnitStop } from "@halonicjs/app";

/**
 * A stop's code → Choose a plan's `for`: the unit to preselect, or `null` to open it with nothing
 * preselected. Choose a plan knows no unit for running at once. A code not here has no Upgrade.
 * A `Map`, so a code such as `plan.constructor` finds nothing.
 */
const upgradeUnits: ReadonlyMap<string, string | null> = new Map([
  ["plan.cost", "cost"],
  ["plan.harnessMinutes", "harnessMinutes"],
  ["plan.concurrency", null],
]);

/**
 * Choose a plan's address for **Upgrade** at `stop`: `plansUrl`, as the computer gave it, plus
 * `for=<unit>` from the fixed table.
 *
 * @returns `undefined`, so there's no **Upgrade**, when no bigger plan raises the limit (a unit's
 * `canUpgrade` is false, or it's a member's share), when the table has no row for the stop, or
 * when `plansUrl` isn't an address
 * @example
 * upgradeAddress("https://account.acme.example/p/plans?from=app", harnessMinutesStop);
 * // "https://account.acme.example/p/plans?from=app&for=harnessMinutes"
 */
export function upgradeAddress(plansUrl: string, stop: PlanStop): string | undefined {
  const code = upgradeCodeOf(stop);
  if (code === undefined || !upgradeUnits.has(code) || !URL.canParse(plansUrl)) return undefined;
  const unit = upgradeUnits.get(code);
  const address = new URL(plansUrl);
  if (typeof unit === "string") address.searchParams.set("for", unit);
  return address.href;
}

/** The stop's code when a bigger plan could lift it; `undefined` for a member's share or a fixed stop. */
function upgradeCodeOf(stop: PlanStop): string | undefined {
  if (stop.kind === "concurrency") return stop.cap === "scope" ? "plan.concurrency" : undefined;
  if (stop.kind !== "unit" || stop.member || !stop.canUpgrade) return undefined;
  return `plan.${stop.unit}`;
}

/**
 * Whether the customer's plan now (the account menu's usage answer) is no longer the one the run
 * stopped on, as after an upgrade in Choose a plan. `false` when either name is missing.
 *
 * @example
 * planChanged("Pro", { ...stop, planName: "Starter" }); // true
 */
export function planChanged(planNow: string | null | undefined, stop: PlanUnitStop): boolean {
  if (planNow === null || planNow === undefined || stop.planName === undefined) return false;
  return planNow !== stop.planName;
}
