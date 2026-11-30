import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  checkStepGate,
  planResume,
  renderManualGuide,
  routesOf,
  type StepOutcome,
  stepperRequestFormat,
  validateStepperRequest,
} from "@halonicjs/action-steppers";
import { parse } from "@halonicjs/schema-kit";
import { FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { shippedCatalog } from "../catalog.ts";
import {
  parseGithubRecording,
  recordedAnswers,
  recordedCalls,
} from "../github-replay.test-helper.ts";
import { definition } from "./create-repository.ts";

type Kept = Record<string, string | number | boolean | null>;

const parameters = {
  owner: "acme",
  name: "new-app",
  visibility: "public",
  environment: "production",
  reviewer: "acme-lead",
  wait_timer: 30,
  branches: "Protected branches only",
  secret: "NPM_TOKEN",
  installation_id: 5150,
};
/** The ruleset check (step 8) and the secret page after it, as steps 1 and 2, so the gate asks about that check alone. */
const fromRulesetCheck = { steps: definition.steps.slice(7, 9) };
const folder = join(import.meta.dirname, "..", "..", "fixtures", "github-create-repository");
const routes = routesOf(definition);

/** The steps' kinds, in order: the create, the label, the environment, the ruleset and its check, the secret, the access, going public and the read-back. */
const kinds = [
  "call",
  "check",
  "call",
  "call",
  "guided",
  "check",
  "guided",
  "check",
  "guided",
  "check",
  "guided",
  "guided",
  "check",
];

/** One step's request, its values sorted into the route's placeholders and body as the page does. */
function requestFor(step: number) {
  const route = routes.find((each) => each.step === step);
  if (route === undefined || route.kind !== "call") throw new Error(`step ${step} isn't a call`);
  const values: Record<string, string | number> = parameters;
  const placeholders = Object.fromEntries(
    Object.keys(route.placeholders).map((name) => [name, String(values[name])]),
  );
  const fromPage = route.body.filter((field) => field.kind === "string");
  const body = Object.fromEntries(fromPage.map((field) => [field.name, values[field.name] ?? ""]));
  const reference = { definition: definition.id, version: definition.version, step, placeholders };
  return fromPage.length === 0 ? reference : { ...reference, body };
}

/** A fake sender signed in to GitHub as `acme-dev` that replays one recorded scenario. */
async function replay(scenario: string, confirms = true) {
  const text = readFileSync(join(folder, `${scenario}.json`), "utf8");
  const recording = parseGithubRecording(text);
  const sender = new FakeActionSender({
    routes,
    signInAs: { github: "acme-dev" },
    answer: recordedAnswers(recording),
    user: { confirms, secret: () => undefined },
  });
  await sender.signIn("github");
  return { sender, recorded: recordedCalls(recording) };
}

/** The manual guide of a request that creates the repository and adds it to a Paperclip project. */
function manualGuide(): string {
  const request = JSON.stringify({
    format: stepperRequestFormat,
    title: "Create acme/new-app",
    reason: "The board said yes on the card.",
    blocks: [
      { kind: "use", ref: "github.create-repository@2", parameters },
      {
        kind: "use",
        ref: "paperclip.add-project-repository@1",
        parameters: {
          host: "paperclip.acme.example",
          company: "ACME",
          project: "new-app",
          owner: "acme",
          repo: "new-app",
        },
      },
    ],
  });
  const checked = validateStepperRequest(request, shippedCatalog);
  if (!checked.ok) throw new Error(checked.error.join("; "));
  return renderManualGuide(checked.value, shippedCatalog);
}

verifies("action-catalog.github-create-repository", () => {
  describe("github.create-repository@2", () => {
    it.each(["New-App", "-new-app", "new_app", "new.app", "", `a${"b".repeat(100)}`])(
      "refuses the repository name %j",
      (name) => {
        expect(parse(definition.parameters, parameters).ok).toBe(true);
        expect(parse(definition.parameters, { ...parameters, name }).ok).toBe(false);
      },
    );

    it.each([
      { visibility: "internal" },
      { installation_id: 0 },
      { secret: "npm-token" },
      { description: "acme" },
      { repo: "new-app" },
    ])("refuses %o", (change) => {
      expect(parse(definition.parameters, { ...parameters, ...change }).ok).toBe(false);
    });

    it("asks for acme/new-app, from the path and the body, before the create call, and sends nothing if the user doesn't confirm", async () => {
      expect(definition.risk).toBe("irreversible");
      expect(routes[0]).toMatchObject({
        step: 1,
        method: "POST",
        risk: "irreversible",
        path: "/orgs/{owner}/repos",
        target: "{owner}/{name}",
      });
      const { sender } = await replay("create-and-check", false);
      expect(await sender.send(requestFor(1))).toEqual({ outcome: "cancelled" });
      expect(sender.sent).toEqual([]);
    });

    it("creates the repository with our defaults, adds the label and environment, and reads the settings back", async () => {
      const { sender, recorded } = await replay("create-and-check");
      const kept = new Map<number, Kept>();
      for (const step of [1, 2, 3, 4, 8, 13]) {
        const gate = checkStepGate(definition, step, {}, kept, parameters);
        expect(gate, `step ${step}`).toEqual({ ok: true });
        const result = await sender.send(requestFor(step));
        if (result.outcome !== "answered") throw new Error(`step ${step}: ${result.outcome}`);
        expect(result.error, `step ${step}`).toBeUndefined();
        kept.set(step, result.kept);
      }
      expect(sender.sent).toEqual(recorded);
      expect(kept.get(1)).toEqual({
        id: 901234,
        full_name: "acme/new-app",
        default_branch: "main",
      });
      const preview = definition.preview(parameters, kept.get(13));
      expect(preview).toHaveLength(definition.steps.length);
      expect(preview[12]).toBe(
        "acme/new-app: public (as asked), default branch `main`, squash merging on (as this stepper sets it), merge commits off (as this stepper sets it), rebase merging off (as this stepper sets it), auto-merge on (as this stepper sets it), deleting the branch after a merge on (as this stepper sets it).",
      );
    });

    it("stops before the label when the new repository's default branch isn't main", async () => {
      const { sender } = await replay("default-branch-master");
      const read = await sender.send(requestFor(2));
      const kept = read.outcome === "answered" ? read.kept : {};
      expect(checkStepGate(definition, 3, {}, new Map([[2, kept]]), parameters)).toEqual({
        ok: false,
        check: 2,
        cause: "requires",
        changes: [],
        message:
          "The new repository's default branch isn't `main`. Rename it on GitHub's Branches page, then resume.",
      });
    });

    it("reads the rulesets after the ruleset step and goes on when ruleset main is active on branches", async () => {
      expect(routes.find((route) => route.step === 8)).toMatchObject({
        method: "GET",
        path: "/repos/{owner}/{name}/rulesets",
        find: { name: "main", source_type: "Repository", target: "branch" },
      });
      const { sender, recorded } = await replay("ruleset-saved");
      const read = await sender.send(requestFor(8));
      expect(sender.sent).toEqual(recorded);
      // The organisation's `main` and the repository's tag ruleset come first; the branch one is kept.
      expect(read).toEqual({ outcome: "answered", status: 200, kept: { enforcement: "active" } });
      const kept = new Map([[1, read.outcome === "answered" ? read.kept : {}]]);
      expect(checkStepGate(fromRulesetCheck, 2, {}, kept, parameters)).toEqual({ ok: true });
    });

    it("stops before the secret when no ruleset main was saved for the repository's branches", async () => {
      const { sender } = await replay("ruleset-missing");
      const read = await sender.send(requestFor(8));
      expect(read).toEqual({ outcome: "answered", status: 200, kept: {} });
      const kept = new Map([[1, read.outcome === "answered" ? read.kept : {}]]);
      expect(checkStepGate(fromRulesetCheck, 2, {}, kept, parameters)).toEqual({
        ok: false,
        check: 1,
        cause: "requires",
        changes: [],
        message:
          "No active ruleset `main` was saved for the new repository's branches. Save it on GitHub's Rulesets page, then resume.",
      });
    });

    it("previews the ruleset check, and the installation as an id from the request", () => {
      const preview = definition.preview(parameters);
      expect(preview[7]).toBe(
        "Then checks on GitHub that an active ruleset `main` for branches was saved in acme/new-app, and stops here if not.",
      );
      expect(preview[10]).toBe(
        "Opens GitHub App installation 5150, an id from the request, where you check it is the agents' app and give it access to acme/new-app.",
      );
      const access = definition.steps[10];
      expect(access?.kind === "guided" && access.instructions[0]).toBe(
        "At the top of the page, check that the app's name is the agents' GitHub App. If it isn't, stop here and decline the request.",
      );
    });

    it("previews a private repository, the read-back before it runs, and a setting that isn't our default", () => {
      const privately = { ...parameters, visibility: "private" };
      const before = definition.preview(privately);
      expect(before[0]).toBe(
        "Creates the private repository acme/new-app with a README, squash merging only, auto-merge on and branches deleted after a merge.",
      );
      expect(before[11]).toBe(
        "Opens acme/new-app's settings; it stays private, so there is nothing to change.",
      );
      expect(before[12]).toBe(
        "Reads acme/new-app's settings back and shows them next to the settings this stepper sets.",
      );
      expect(definition.preview(parameters)[11]).toBe(
        "Opens acme/new-app's settings, where you make it public. Everyone can then see it, and that can't be undone.",
      );
      const changed = {
        visibility: "private",
        default_branch: "main",
        allow_squash_merge: true,
        allow_merge_commit: true,
        allow_rebase_merge: false,
        allow_auto_merge: false,
        delete_branch_on_merge: true,
      };
      expect(definition.preview(parameters, changed)[12]).toBe(
        "acme/new-app: private (the request asked for public), default branch `main`, squash merging on (as this stepper sets it), merge commits on (this stepper sets it off), rebase merging off (as this stepper sets it), auto-merge off (this stepper sets it on), deleting the branch after a merge on (as this stepper sets it).",
      );
      expect(definition.targets(parameters)).toEqual([
        { service: "github", kind: "repository", name: "acme/new-app" },
      ]);
    });

    it("reuses the environment and secret steps, with the repository as {name} and the secret as {secret}", () => {
      expect(definition.steps.map((step) => step.kind)).toEqual(kinds);
      expect(routes.find((route) => route.step === 6)).toMatchObject({
        path: "/repos/{owner}/{name}/environments/{environment}",
      });
      expect(routes.find((route) => route.step === 10)).toMatchObject({
        path: "/repos/{owner}/{name}/actions/secrets/{secret}",
      });
      const calls = routes.filter((route) => route.kind === "call" && route.method !== "GET");
      expect(calls.map((route) => route.kind === "call" && route.target)).toEqual([
        "{owner}/{name}",
        "{owner}/{name}",
        "{owner}/{name}",
      ]);
    });

    it("after a failed access step, Resume runs only that step, going public and the read-back", () => {
      const outcomes = new Map<number, StepOutcome>();
      for (let step = 1; step <= 10; step++) outcomes.set(step, "succeeded");
      outcomes.set(11, "failed");
      expect(planResume(definition.steps, outcomes)).toEqual({ kind: "run", steps: [11, 12, 13] });
    });

    it("gives a numbered manual guide that starts on GitHub's new repository page and ends on the Paperclip project", () => {
      expect(manualGuide()).toBe(
        [
          "`Create acme/new-app`",
          "",
          "Do these steps in order, signed in with your own account:",
          "1. Open https://github.com/organizations/acme/repositories/new",
          "2. Set **Repository name** to `new-app`.",
          "3. Choose **Private**, and tick **Add a README file**.",
          "4. Click **Create repository**.",
          "5. On the new repository's **Settings** page, under **Pull Requests**, allow squash merging only, and tick **Allow auto-merge** and **Automatically delete head branches**.",
          "6. Open https://github.com/acme/new-app",
          "7. Check that the repository shows **Private** next to its name, and that its branch is `main`.",
          "8. Open https://github.com/acme/new-app/labels",
          "9. Click **New label**, set **Label name** to `built-on:paperclip` and click **Create label**.",
          "10. Open https://github.com/acme/new-app/settings/environments/new",
          "11. Set **Name** to `production` and click **Configure environment**.",
          "12. Open https://github.com/acme/new-app/settings/environments",
          "13. Click `production`.",
          "14. Under **Deployment protection rules**, tick **Required reviewers** and add `acme-lead`.",
          "15. Tick **Wait timer** and set it to `30` minutes, or untick it for 0.",
          "16. Click **Save protection rules**.",
          "17. Under **Deployment branches and tags**, choose `Protected branches only`.",
          "18. Open https://github.com/acme/new-app/settings/environments",
          "19. Click `production` and check the rules you just set are shown.",
          "20. Open https://github.com/acme/new-app/settings/rules/new",
          "21. Set **Ruleset Name** to `main` and **Enforcement status** to **Active**.",
          "22. Under **Target branches**, click **Add target** and choose **Include default branch**.",
          "23. Under **Rules**, tick **Require a pull request before merging**, **Require status checks to pass** with the check `ci-ok`, **Require merge queue** and **Block force pushes**.",
          "24. Click **Create**.",
          "25. Open https://github.com/acme/new-app/settings/rules",
          "26. Check that the ruleset `main` is listed and shows **Active**.",
          "27. Open https://github.com/acme/new-app/settings/secrets/actions",
          "28. On the **Secrets** tab, under **Repository secrets**, find `NPM_TOKEN` and click its pencil icon. If it isn't listed, click **New repository secret** and set **Name** to `NPM_TOKEN`.",
          "29. Paste or type the value into **Secret** (or **Value**). Type it only there, never in a chat or a request.",
          "30. Click **Update secret** (or **Add secret**).",
          "31. Open https://github.com/acme/new-app/settings/secrets/actions",
          "32. Check that `NPM_TOKEN` is listed under **Repository secrets** and was updated just now.",
          "33. Open https://github.com/organizations/acme/settings/installations/5150",
          "34. At the top of the page, check that the app's name is the agents' GitHub App. If it isn't, stop here and decline the request.",
          "35. Under **Repository access**, if **All repositories** is chosen, the agents already have `new-app`: go on.",
          "36. Otherwise, with **Only select repositories** chosen, click **Select repositories**, choose `new-app`, and click **Save**.",
          "37. Open https://github.com/acme/new-app/settings",
          "38. The request asks for a `public` repository. If that's `private`, there's nothing to do here: it is private already.",
          "39. If it's `public`: under **Danger Zone**, click **Change visibility**, then **Change to public**.",
          "40. Read what GitHub says will change, type the repository's name to confirm, and click the button below it.",
          "41. Open https://github.com/acme/new-app/settings",
          "42. Check that the default branch is `main`, and that under **Pull Requests** only squash merging is allowed, with auto-merge and deleting head branches ticked.",
          "43. Open https://paperclip.acme.example/ACME/projects/new-app",
          "44. Sign in to this Paperclip as a board member if the page asks.",
          "45. Open the project's **Workspaces** and click **Add workspace**.",
          "46. Choose GitHub, add the repository `acme`/`new-app`, and save.",
          "",
        ].join("\n"),
      );
    });
  });
});
