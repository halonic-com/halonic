import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { assertCheckFind, findListItem } from "./check-find.ts";
import { checkStepGate } from "./check-gate.ts";
import cases from "./golden/check-find-cases.json" with { type: "json" };
import { routesOf } from "./step-routes.ts";
import type { CheckStep, GuidedStep, StepperDefinition } from "./stepper-types.ts";
import { strictParameters } from "./strict-parameters.ts";

const readRulesets: CheckStep = {
  kind: "check",
  path: "/repos/{owner}/{repo}/rulesets",
  find: { name: "main", source_type: "Repository", target: "branch" },
  keep: ["enforcement"],
  requires: [
    {
      name: "enforcement",
      equals: "active",
      reason: "No active ruleset `main` was saved. Save it on GitHub, then resume.",
    },
  ],
  manual: { url: "https://github.com/{owner}/{repo}/settings/rules", instructions: ["Look."] },
};

const openSettings: GuidedStep = {
  kind: "guided",
  address: "https://github.com/{owner}/{repo}/settings",
  instructions: ["Look."],
  checkedOn: "2026-11-30",
};

function definition(check: CheckStep): StepperDefinition {
  return {
    id: "acme.check-ruleset",
    version: 1,
    service: "github",
    title: "Check the ruleset",
    summary: "Checks a repository's ruleset.",
    risk: "admin",
    parameters: strictParameters({
      owner: { kind: "text", pattern: /^[A-Za-z0-9-]{1,39}$/ },
      repo: { kind: "text", pattern: /^[A-Za-z0-9._-]{1,100}$/ },
    }),
    steps: [check, openSettings],
    targets: () => [],
    preview: () => [],
  };
}

verifies("action-steppers.check-find", () => {
  describe("findListItem, on the cases the shell runs too", () => {
    it.each(cases.matches)("$case", ({ find, answer, item }) => {
      const found = findListItem(answer, find);
      const expected = item === null || !Array.isArray(answer) ? undefined : answer[item];
      expect(found).toBe(expected);
    });
  });

  describe("assertCheckFind, on the cases the shell's route list refuses too", () => {
    it.each(cases.refused)("refuses $case", ({ find }) => {
      expect(() => assertCheckFind(find as Record<string, unknown>, "acme step 1")).toThrow(
        /^acme step 1: find /,
      );
    });

    it("takes every find of the matching cases", () => {
      for (const { find } of cases.matches) {
        expect(() => assertCheckFind(find, "acme step 1")).not.toThrow();
      }
    });
  });

  describe("routesOf and a check with find", () => {
    it("writes the find on the check's GET route", () => {
      expect(routesOf(definition(readRulesets))[0]).toEqual(
        expect.objectContaining({
          kind: "call",
          method: "GET",
          path: "/repos/{owner}/{repo}/rulesets",
          find: { name: "main", source_type: "Repository", target: "branch" },
          keep: ["enforcement"],
        }),
      );
    });

    it("leaves find off a check without one", () => {
      const { find: _, ...plain } = readRulesets;
      expect(routesOf(definition(plain))[0]).not.toHaveProperty("find");
    });

    it("throws, naming the step, for a find the shell would refuse", () => {
      const dotted = { ...readRulesets, find: { "conditions.ref_name": "main" } };
      expect(() => routesOf(definition(dotted))).toThrow(
        'acme.check-ruleset@1 step 1: find "conditions.ref_name" isn\'t a top-level field name',
      );
    });
  });

  describe("checkStepGate after a check with find", () => {
    const rulesets = definition(readRulesets);

    it("lets the next step run when the found item holds the rule", () => {
      const kept = new Map([[1, { enforcement: "active" }]]);
      expect(checkStepGate(rulesets, 2, {}, kept)).toEqual({ ok: true });
    });

    it("stops with the rule's reason when no item matched, so nothing was kept", () => {
      expect(checkStepGate(rulesets, 2, {}, new Map([[1, {}]]))).toEqual({
        ok: false,
        check: 1,
        cause: "requires",
        changes: [],
        message: "No active ruleset `main` was saved. Save it on GitHub, then resume.",
      });
    });

    it("stops with the rule's reason when the found item breaks it", () => {
      const kept = new Map([[1, { enforcement: "evaluate" }]]);
      expect(checkStepGate(rulesets, 2, {}, kept)).toEqual(
        expect.objectContaining({ ok: false, cause: "requires" }),
      );
    });
  });
});
