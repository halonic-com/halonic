/**
 * Two invented requests for the stepper run's tests: the user saves a setting on GitHub's page, a
 * check reads when it was last saved, and only then a call publishes it, or a second page opens.
 * The shipped `github.create-repository@1` has pages after such checks too; these keep the gate's
 * tests small (HAL-20325). They use the `acme` organisation on GitHub, never a real workspace.
 */
import {
  routesOf,
  type StepperCatalog,
  type StepperDefinition,
  strictParameters,
} from "@halonicjs/action-steppers";
import type { InboxActionRequest } from "@halonicjs/ports";

type Values = Record<string, string | number>;

const manual = { url: "https://github.com/{owner}/{repo}/settings", instructions: ["Do it here."] };

/** The page the guided step opens for `acme/app`. */
export const settingsPage = "https://github.com/acme/app/settings";

/** A guided step, a check that names `changedAfterStart`, then a call. */
export const guidedCheckCall: StepperDefinition<Values> = {
  id: "acme.guided-check-call",
  version: 1,
  service: "github",
  title: "Save a setting, then publish it",
  summary:
    "You save a setting on GitHub's own page; Halonic checks it was saved, then publishes it.",
  risk: "admin",
  parameters: strictParameters({
    owner: { kind: "text", pattern: /^[A-Za-z0-9-]{1,39}$/ },
    repo: { kind: "text", pattern: /^[A-Za-z0-9._-]{1,100}$/ },
  }),
  steps: [
    {
      kind: "guided",
      address: "https://github.com/{owner}/{repo}/settings",
      instructions: ["Change the setting and click **Save**."],
      checkedOn: "2026-11-27",
    },
    {
      kind: "check",
      path: "/repos/{owner}/{repo}/setting",
      keep: ["updated_at"],
      changedAfterStart: "updated_at",
      manual,
    },
    {
      kind: "call",
      method: "POST",
      path: "/repos/{owner}/{repo}/setting/publish",
      body: [],
      keep: [],
      manual,
    },
  ],
  targets: (parameters) => [
    { service: "github", kind: "repository", name: `${parameters["owner"]}/${parameters["repo"]}` },
  ],
  preview: () => ["Opens the settings page.", "Checks the setting was saved.", "Publishes it."],
};

/** The page the second guided step of `acme.guided-check-page@1` opens for `acme/app`. */
export const accessPage = "https://github.com/acme/app/settings/access";

/** A guided step, the same check, then a second guided step, as a user meets the gate on screen. */
export const guidedCheckPage: StepperDefinition<Values> = {
  ...guidedCheckCall,
  id: "acme.guided-check-page",
  title: "Save a setting, then set who has access",
  summary:
    "You save a setting on GitHub's own page; Halonic checks it was saved, then you set access.",
  steps: [
    ...guidedCheckCall.steps.slice(0, 2),
    {
      kind: "guided",
      address: "https://github.com/{owner}/{repo}/settings/access",
      instructions: ["Choose who has access and click **Save**."],
      checkedOn: "2026-11-27",
    },
  ],
  preview: () => ["Opens the settings page.", "Checks the setting was saved.", "Opens access."],
};

/** Save and publish the setting of `acme/app`. */
export const guidedCheckCallRequest: InboxActionRequest = {
  definition: "acme.guided-check-call",
  version: 1,
  parameters: { owner: "acme", repo: "app" },
  expires: "2026-11-27T12:00:00.000Z",
};

/** Save the setting of `acme/app`, then set who has access. */
export const guidedCheckPageRequest: InboxActionRequest = {
  ...guidedCheckCallRequest,
  definition: "acme.guided-check-page",
};

const definitions = [guidedCheckCall, guidedCheckPage];

/** The routes the shell would compile for the two definitions. */
export const guidedCheckCallRoutes = definitions.flatMap((definition) => routesOf(definition));

/** A catalog with only those two definitions and their routes. */
export const guidedCheckCallCatalog: StepperCatalog = {
  definition: (id, version) =>
    definitions.find((definition) => definition.id === id && definition.version === version),
  stepType: () => undefined,
  browserOrigins: [],
  route: (id, version, step) =>
    guidedCheckCallRoutes.find(
      (route) => route.definition === id && route.version === version && route.step === step,
    ),
};
