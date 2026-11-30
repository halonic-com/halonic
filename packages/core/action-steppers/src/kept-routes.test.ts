import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { checkStepGate, type KeptByStep } from "./check-gate.ts";
import { routesOf } from "./step-routes.ts";
import type { CallStep, CheckStep, Step, StepperDefinition } from "./stepper-types.ts";
import { strictParameters } from "./strict-parameters.ts";

const page = { url: "https://github.com/{owner}", instructions: ["Open the organisation."] };

const createRepository: CallStep = {
  kind: "call",
  method: "POST",
  path: "/orgs/{owner}/repos",
  body: [{ name: "name", kind: "parameter" }],
  keep: ["id", "full_name", "owner.id"],
  target: "{owner}/{name}",
  manual: page,
};

const appMismatch = "The installation isn't the agents' GitHub App.";
const accountMismatch = "The installation isn't on the new repository's organisation.";
const notOnFirstPage = "The installation isn't among your first 100 GitHub App installations.";

const readInstallation: CheckStep = {
  kind: "check",
  path: "/user/installations?per_page=100",
  keep: ["id", "app_id", "app_slug", "account.id"],
  pick: {
    list: "installations",
    field: "id",
    placeholder: "installation_id",
    reason: notOnFirstPage,
  },
  requires: [
    { name: "app_id", equals: 12_345, reason: appMismatch },
    { name: "account.id", equalsKept: { step: 1, field: "owner.id" }, reason: accountMismatch },
  ],
  manual: page,
};

const addToInstallation: CallStep = {
  kind: "call",
  method: "PUT",
  path: "/user/installations/{installation}/repositories/{repository_id}",
  kept: {
    installation: { step: 2, field: "id", pattern: "^[0-9]{1,15}$" },
    repository_id: { step: 1, field: "id", pattern: "^[0-9]{1,15}$" },
    full_name: { step: 1, field: "full_name", pattern: "^[A-Za-z0-9._-]{1,140}$" },
    app_slug: { step: 2, field: "app_slug", pattern: "^[a-z0-9-]{1,34}$" },
  },
  body: [],
  keep: [],
  target: "{full_name} for {app_slug}",
  manual: page,
};

const acmeKept = addToInstallation.kept ?? {};

function definition(steps: readonly Step[]): StepperDefinition {
  return {
    id: "github.create-repository",
    version: 2,
    service: "github",
    title: "Create a repository",
    summary: "Creates a repository and gives the agents access.",
    risk: "irreversible",
    parameters: strictParameters({
      owner: { kind: "text", pattern: /^[A-Za-z0-9-]{1,39}$/ },
      name: { kind: "text", pattern: /^[A-Za-z0-9._-]{1,100}$/ },
      installation_id: { kind: "integer", min: 1, max: 999_999_999_999_999 },
    }),
    steps,
    targets: () => [],
    preview: () => [],
  };
}

const acme = definition([createRepository, readInstallation, addToInstallation]);

function withKept(
  kept: NonNullable<CallStep["kept"]>,
  target = "{full_name} for {app_slug}",
): StepperDefinition {
  return definition([createRepository, readInstallation, { ...addToInstallation, kept, target }]);
}

/** What steps 1 and 2 kept, as the stepper's record holds it. */
function keptBy(entries: [number, Record<string, string | number>][]): KeptByStep {
  return new Map(entries);
}

const repositoryId = { step: 1, field: "id", pattern: "^[0-9]{1,15}$" };

verifies("action-steppers.kept-placeholders", () => {
  describe("routesOf with kept placeholders", () => {
    it("fills the add call's ids and target names from earlier answers, with the check's rules", () => {
      const route = routesOf(acme).find((each) => each.step === 3);

      expect(route).toMatchObject({
        kind: "call",
        method: "PUT",
        placeholders: {},
        target: "{full_name} for {app_slug}",
        keptPlaceholders: {
          installation: {
            step: 2,
            field: "id",
            pattern: "^[0-9]{1,15}$",
            equals: { app_id: 12_345 },
            equalsKept: { "account.id": { step: 1, field: "owner.id" } },
          },
          repository_id: { step: 1, field: "id", pattern: "^[0-9]{1,15}$" },
        },
      });
      // A call keeps no rules, so a value from step 1 carries none.
      const fromCall = route?.kind === "call" ? route.keptPlaceholders?.["repository_id"] : {};
      expect(fromCall).not.toHaveProperty("equals");
    });

    it("gives the check its pick and the pick's parameter as a placeholder", () => {
      const route = routesOf(acme).find((each) => each.step === 2);

      expect(route).toMatchObject({
        method: "GET",
        path: "/user/installations?per_page=100",
        placeholders: { installation_id: "^[0-9]{1,16}$" },
        pick: { list: "installations", field: "id", placeholder: "installation_id" },
      });
    });

    const guided: Step = {
      kind: "guided",
      address: "https://github.com/{owner}",
      instructions: ["Look."],
      checkedOn: "2026-11-30",
    };
    const pattern = "^[0-9]{1,15}$";

    it.each([
      ["the same step", { step: 3, field: "id", pattern }, "3: step 3's id isn't an earlier step"],
      [
        "a guided step",
        { step: 3, field: "id", pattern },
        "4: step 3's id isn't a check or a call",
      ],
      [
        "an unkept field",
        { step: 1, field: "node_id", pattern },
        "3: step 1's node_id isn't a field",
      ],
      [
        "an unanchored pattern",
        { step: 1, field: "id", pattern: "[0-9]+" },
        "3: kept {repository_id}",
      ],
      ["a broken pattern", { step: 1, field: "id", pattern: "^[0-9$" }, "3: kept {repository_id}"],
    ])("refuses a kept value from %s", (named, repository, message) => {
      const call = {
        ...addToInstallation,
        kept: { ...acmeKept, repository_id: repository },
      };
      const steps: Step[] = [createRepository, readInstallation, call];
      if (named === "a guided step") steps.splice(2, 0, guided);

      expect(() => routesOf(definition(steps))).toThrow(
        `github.create-repository@2 step ${message}`,
      );
    });

    it("refuses a kept name that is also a parameter, or that nothing uses", () => {
      expect(() => routesOf(withKept({ ...acmeKept, name: repositoryId }))).toThrow(
        "github.create-repository@2 step 3: kept {name} is also a parameter",
      );
      expect(() => routesOf(withKept({ ...acmeKept, spare: repositoryId }))).toThrow(
        "github.create-repository@2 step 3: kept {spare} isn't in the path or the target",
      );
    });

    it("refuses a target that names something neither a placeholder nor kept", () => {
      expect(() => routesOf(withKept(acmeKept, "{full_name} for {app}"))).toThrow(
        /`\{app\}` in the target/,
      );
    });

    it("refuses an equalsKept rule over a field no earlier step keeps", () => {
      const check: CheckStep = {
        ...readInstallation,
        requires: [
          { name: "account.id", equalsKept: { step: 1, field: "owner.login" }, reason: "x" },
        ],
      };
      expect(() => routesOf(definition([createRepository, check]))).toThrow(
        "github.create-repository@2 step 2: step 1's owner.login isn't a field that step keeps",
      );
    });

    it("refuses a pick over a field the check doesn't keep, or a placeholder that isn't a parameter", () => {
      const pick = readInstallation.pick ?? { list: "", field: "", placeholder: "", reason: "" };
      const overField = { ...readInstallation, pick: { ...pick, field: "node_id" } };
      const overName = { ...readInstallation, pick: { ...pick, placeholder: "installation" } };

      expect(() => routesOf(definition([createRepository, overField]))).toThrow(
        'github.create-repository@2 step 2: pick field "node_id" isn\'t a kept field',
      );
      expect(() => routesOf(definition([createRepository, overName]))).toThrow(
        "github.create-repository@2 step 2: {installation} isn't a parameter",
      );
    });
  });
});

verifies("action-steppers.kept-check-rules", () => {
  describe("checkStepGate with kept-value rules and a pick", () => {
    const created = { id: 1_296_269, full_name: "acme/app", "owner.id": 42 };
    const installation = { id: 77, app_id: 12_345, app_slug: "acme-agents", "account.id": 42 };

    it("lets the add call run when the installation is the app's and on the new repository's account", () => {
      const kept = keptBy([
        [1, created],
        [2, installation],
      ]);
      expect(checkStepGate(acme, 3, {}, kept)).toEqual({ ok: true });
    });

    it("stops with the rule's reason when the account differs or step 1 kept nothing", () => {
      const otherAccount = keptBy([
        [1, { ...created, "owner.id": 7 }],
        [2, installation],
      ]);
      const notCreated = keptBy([[2, installation]]);
      const stop = {
        ok: false,
        check: 2,
        cause: "requires",
        changes: [],
        message: accountMismatch,
      };

      expect(checkStepGate(acme, 3, {}, otherAccount)).toEqual(stop);
      expect(checkStepGate(acme, 3, {}, notCreated)).toEqual(stop);
    });

    it("stops with the app rule's reason for another app's installation", () => {
      const kept = keptBy([
        [1, created],
        [2, { ...installation, app_id: 99 }],
      ]);
      expect(checkStepGate(acme, 3, {}, kept)).toMatchObject({
        cause: "requires",
        message: appMismatch,
      });
    });

    it("stops with not-picked and the pick's reason when the installation wasn't on the first page", () => {
      const kept = keptBy([
        [1, created],
        [2, {}],
      ]);
      expect(checkStepGate(acme, 3, {}, kept)).toEqual({
        ok: false,
        check: 2,
        cause: "not-picked",
        changes: [],
        message: notOnFirstPage,
      });
    });
  });
});
