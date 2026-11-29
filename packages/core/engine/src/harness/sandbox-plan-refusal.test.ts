import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { planLimitStop } from "../meter/plan-stops.ts";
import {
  isSandboxPlanRefusal,
  SandboxPlanRefusedError,
} from "../meter/sandbox-plan-refused-error.ts";
import { failureCauseOf } from "../run/failure-cause-of.ts";
import { runFailureReasonOf } from "../run/run-failure-reason-of.ts";
import { runCallOn as runOn } from "./harness-call-test-kit.test-helper.ts";
import { harnessPorts } from "./harness-test-kit.test-helper.ts";

const costStop = planLimitStop({
  unit: "cost",
  used: 4.5,
  limit: 5,
  currency: "EUR",
  resetsAt: "2026-12-01T00:00:00.000Z",
  plan: { id: "pro", version: 3, name: "Pro" },
  canUpgrade: true,
  reserve: { needed: 2, left: 0.5 },
});

verifies("engine.sandbox-plan-refusal", () => {
  it("fails the step with the plan's code when the sandbox's open is refused by the plan", async () => {
    const ports = harnessPorts();
    ports.sandbox.openError = new SandboxPlanRefusedError(costStop);

    const { error, written } = await runOn(ports);

    expect(error).toBe(ports.sandbox.openError);
    expect(failureCauseOf(error)).toMatchObject({ kind: "limit_reached", code: "plan.cost" });
    expect(written.map((event) => event.type)).not.toContain("sandbox.opened");
  });

  it("knows the refusal by its brand, as from another copy of the engine", async () => {
    const otherCopy = Object.assign(new Error(costStop.error), {
      [Symbol.for("halonic.engine.sandbox-plan-refusal")]: true,
    });
    const ports = harnessPorts();
    ports.sandbox.openError = otherCopy;

    const { error } = await runOn(ports);

    expect(error).toBe(otherCopy);
    expect(isSandboxPlanRefusal(new Error("plan.cost"))).toBe(false);
  });

  it("still fails any other open error with sandbox-start-failed", async () => {
    const ports = harnessPorts();
    ports.sandbox.openError = new Error("the container didn't start");

    const { error } = await runOn(ports);

    expect(runFailureReasonOf(error)).toEqual({ reason: "sandbox-start-failed" });
  });
});
