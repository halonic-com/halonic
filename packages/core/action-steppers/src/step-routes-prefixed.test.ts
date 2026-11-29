import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { routesOf } from "./step-routes.ts";
import type { CallBodyField, CallStep, StepperDefinition } from "./stepper-types.ts";
import { strictParameters } from "./strict-parameters.ts";

function pushRef(field: CallBodyField): CallStep {
  return {
    kind: "call",
    method: "POST",
    path: "/repos/{owner}/{repo}/git/refs",
    body: [field, { name: "sha", kind: "parameter" }],
    keep: [],
    target: "{owner}/{repo} {ref}",
    manual: { url: "https://github.com/{owner}/{repo}/tags", instructions: ["Push the tag."] },
  };
}

function definition(field: CallBodyField): StepperDefinition {
  return {
    id: "acme.push-ref",
    version: 1,
    service: "github",
    title: "Push a ref",
    summary: "Pushes a ref.",
    risk: "irreversible",
    parameters: strictParameters({
      owner: { kind: "text", pattern: /^[A-Za-z0-9-]{1,39}$/ },
      repo: { kind: "text", pattern: /^[A-Za-z0-9._-]{1,100}$/ },
      tag: { kind: "text", pattern: /^v[0-9]{1,9}-test$/ },
      branch: { kind: "choice", options: ["main", "next"] },
      note: { kind: "text", pattern: /^[a-z]{1,9}$/, optional: true },
      run_id: { kind: "integer", min: 1, max: 9_007_199_254_740_991 },
      sha: { kind: "text", pattern: /^[0-9a-f]{40}$/ },
    }),
    steps: [pushRef(field)],
    targets: () => [],
    preview: () => [],
  };
}

const prefixed = (prefix: string, parameter: string): CallBodyField => ({
  name: "ref",
  kind: "prefixed-parameter",
  prefix,
  parameter,
});

verifies("action-steppers.prefixed-body-field", () => {
  describe("routesOf with a prefixed-parameter body field", () => {
    it("builds a string field whose pattern is the prefix and the parameter's pattern, which a target may name", () => {
      const [route] = routesOf(definition(prefixed("refs/tags/", "tag")));

      expect(route).toMatchObject({
        target: "{owner}/{repo} {ref}",
        body: [
          { name: "ref", kind: "string", pattern: "^refs/tags/v[0-9]{1,9}-test$" },
          { name: "sha", kind: "string", pattern: "^[0-9a-f]{40}$" },
        ],
      });
    });

    it("keeps a choice's group, so the prefix stays in front of every option", () => {
      const [route] = routesOf(definition(prefixed("refs/heads/", "branch")));
      const pattern = "^refs/heads/(?:main|next)$";

      expect(route).toMatchObject({
        body: [{ name: "ref", kind: "string", pattern }, { name: "sha" }],
      });
      expect(new RegExp(pattern).test("refs/heads/next")).toBe(true);
      expect(new RegExp(pattern).test("next")).toBe(false);
    });

    it("throws for a prefix with a pattern character", () => {
      expect(() => routesOf(definition(prefixed("refs.tags/", "tag")))).toThrow(
        "acme.push-ref@1 step 1: prefixed field ref needs a prefix of letters, digits, /, _ or -",
      );
      expect(() => routesOf(definition(prefixed("", "tag")))).toThrow("needs a prefix");
    });

    it("throws for a parameter that is missing, an integer or optional", () => {
      expect(() => routesOf(definition(prefixed("refs/tags/", "version")))).toThrow(
        "acme.push-ref@1 step 1: {version} isn't a parameter",
      );
      expect(() => routesOf(definition(prefixed("refs/tags/", "run_id")))).toThrow(
        "prefixed field ref needs a text or choice parameter, and {run_id} isn't one",
      );
      expect(() => routesOf(definition(prefixed("refs/tags/", "note")))).toThrow(
        "prefixed field ref can't take the optional parameter {note}",
      );
    });
  });
});
