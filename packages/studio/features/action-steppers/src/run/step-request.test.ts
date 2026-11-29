import type { Step } from "@halonicjs/action-steppers";
import type { ActionCallRoute, ActionOperationRoute, InboxActionRequest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { setsSecret, stepRequest } from "./step-request.ts";

const setSecret: ActionOperationRoute = {
  kind: "operation",
  definition: "paperclip.set-secret",
  version: 1,
  step: 1,
  service: "paperclip",
  risk: "admin",
  placeholders: { name: "^[A-Z][A-Z0-9_]{0,63}$" },
  operation: "paperclip.set-secret",
  body: [{ name: "value", kind: "secret-input" }],
  keep: ["setOn"],
};

const request: InboxActionRequest = {
  definition: "paperclip.set-secret",
  version: 1,
  parameters: { host: "paperclip.acme.example", company: "ACME", name: "ACME_API_KEY" },
  expires: "2026-11-29T12:00:00.000Z",
};

verifies("action-steppers.shell-run", () => {
  describe("an operation step", () => {
    it("sends only its reference: the sender asks for the secret in its own dialog", () => {
      const sent = stepRequest(request, setSecret, undefined);
      expect(sent).toEqual({
        definition: "paperclip.set-secret",
        version: 1,
        step: 1,
        placeholders: { name: "ACME_API_KEY" },
      });
    });

    it("counts as setting a secret, so its answer may only say when", () => {
      expect(setsSecret(setSecret)).toBe(true);
      expect(setsSecret({ ...setSecret, body: [] })).toBe(false);
      expect(setsSecret(undefined)).toBe(false);
    });
  });
});

const pushTag: ActionCallRoute = {
  kind: "call",
  definition: "acme.push-test-tag",
  version: 1,
  step: 1,
  service: "github",
  risk: "irreversible",
  placeholders: { owner: "^[A-Za-z0-9-]{1,39}$", repo: "^[A-Za-z0-9._-]{1,100}$" },
  method: "POST",
  path: "/repos/{owner}/{repo}/git/refs",
  body: [
    {
      name: "ref",
      kind: "string",
      pattern: "^refs\\/tags\\/v[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}-test\\.[0-9]{1,9}$",
    },
    { name: "sha", kind: "string", pattern: "^[0-9a-f]{40}$" },
  ],
  keep: [],
};

const pushTagStep: Step = {
  kind: "call",
  method: "POST",
  path: "/repos/{owner}/{repo}/git/refs",
  body: [
    { name: "ref", kind: "prefixed-parameter", prefix: "refs/tags/", parameter: "tag" },
    { name: "sha", kind: "parameter" },
  ],
  keep: [],
  manual: { url: "https://github.com/{owner}/{repo}/tags", instructions: ["Push the tag."] },
};

const sha = "0123456789abcdef0123456789abcdef01234567";

function pushTagRequest(parameters: InboxActionRequest["parameters"]): InboxActionRequest {
  return { definition: "acme.push-test-tag", version: 1, parameters, expires: request.expires };
}

verifies("action-steppers.prefixed-field-request", () => {
  describe("a call step with a prefixed field", () => {
    it("sends the prefix and the field's parameter under the field's name", () => {
      const parameters = { owner: "acme", repo: "app", tag: "v1.2.3-test.1", sha };
      const sent = stepRequest(pushTagRequest(parameters), pushTag, pushTagStep);
      expect(sent).toEqual({
        definition: "acme.push-test-tag",
        version: 1,
        step: 1,
        placeholders: { owner: "acme", repo: "app" },
        body: { ref: "refs/tags/v1.2.3-test.1", sha },
      });
    });

    it("leaves the field out when the parameter is missing, so the sender refuses the step", () => {
      const sent = stepRequest(
        pushTagRequest({ owner: "acme", repo: "app", sha }),
        pushTag,
        pushTagStep,
      );
      expect(sent).toMatchObject({ body: { sha } });
      expect("body" in sent && sent.body !== undefined && "ref" in sent.body).toBe(false);
    });
  });
});
