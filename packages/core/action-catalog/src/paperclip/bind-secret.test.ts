import { parse } from "@halonicjs/schema-kit";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  acceptedValueNames,
  guidedAddresses,
  manualGuideOf,
  secretFields,
} from "../guided-test-support.ts";
import { definition } from "./bind-secret.ts";

const parameters = {
  host: "paperclip.acme.example",
  company: "ACME",
  name: "ANTHROPIC_API_KEY",
  agent: "Writer",
  variable: "ANTHROPIC_API_KEY",
};

verifies("action-catalog.paperclip-bind-secret", () => {
  describe("paperclip.bind-secret@1", () => {
    it("is one irreversible guided step on the Secrets page of the host it names, with no paste-back and no input", () => {
      // Binding hands the agent the value, which removing access can't take back.
      expect(definition.risk).toBe("irreversible");
      expect(definition.steps.map((step) => step.kind)).toEqual(["guided"]);
      expect(guidedAddresses(definition, parameters)).toEqual([
        "https://paperclip.acme.example/ACME/company/settings/secrets",
      ]);
      expect(secretFields(definition)).toEqual([]);
      expect(
        definition.steps.some((step) => step.kind === "guided" && step.result !== undefined),
      ).toBe(false);
    });

    it("refuses a value, secret, key or token next to its parameters", () => {
      expect(parse(definition.parameters, parameters).ok).toBe(true);
      expect(acceptedValueNames(definition, parameters)).toEqual([]);
    });

    it("refuses an agent or variable name outside its pattern", () => {
      for (const agent of ["", "Writer\nThen click Delete", "1Writer"]) {
        expect(parse(definition.parameters, { ...parameters, agent }).ok).toBe(false);
      }
      for (const variable of ["anthropic", "PATH=/tmp", "A B"]) {
        expect(parse(definition.parameters, { ...parameters, variable }).ok).toBe(false);
      }
    });

    it("previews which agent gets which secret, and that it can read the value", () => {
      expect(definition.preview(parameters)).toEqual([
        "Opens the Secrets page of ACME on paperclip.acme.example, where you give the agent Writer the secret ANTHROPIC_API_KEY as ANTHROPIC_API_KEY. The agent can read its value from then on.",
      ]);
      expect(definition.targets(parameters)).toEqual([
        { service: "paperclip", kind: "Paperclip", name: "paperclip.acme.example" },
        { service: "paperclip", kind: "secret", name: "ANTHROPIC_API_KEY" },
        { service: "paperclip", kind: "agent", name: "Writer" },
      ]);
    });

    it("gives a manual guide for the one secret and the one agent", () => {
      expect(manualGuideOf(definition, parameters, "Set up acme")).toBe(
        [
          "`Set up acme`",
          "",
          "Do these steps in order, signed in with your own account:",
          "1. Open https://paperclip.acme.example/ACME/company/settings/secrets",
          "2. Sign in to this Paperclip as a board member if the page asks.",
          "3. Open the secret `ANTHROPIC_API_KEY`.",
          "4. Under **Agent access**, choose `Writer` as the **Agent** and type `ANTHROPIC_API_KEY` as the **Env var**.",
          "5. Check the agent's name once more: `Writer` can read the value from its next run. Then click **Add**.",
          "",
        ].join("\n"),
      );
    });
  });
});

/** One name for each entry of the deny list, and the entry it falls under. */
const deniedVariables = [
  ["NPM_CONFIG_*", "NPM_CONFIG_REGISTRY"],
  ["GOPROXY", "GOPROXY"],
  ["PIP_INDEX_URL", "PIP_INDEX_URL"],
  ["PIP_EXTRA_INDEX_URL", "PIP_EXTRA_INDEX_URL"],
  ["UV_INDEX_URL", "UV_INDEX_URL"],
  ["UV_DEFAULT_INDEX", "UV_DEFAULT_INDEX"],
  ["OPENAI_API_BASE", "OPENAI_API_BASE"],
  ["AWS_ENDPOINT_URL*", "AWS_ENDPOINT_URL"],
  ["AWS_ENDPOINT_URL*", "AWS_ENDPOINT_URL_S3"],
  ["CLAUDE_CODE_SHELL_PREFIX", "CLAUDE_CODE_SHELL_PREFIX"],
  ["EDITOR", "EDITOR"],
  ["VISUAL", "VISUAL"],
  ["BROWSER", "BROWSER"],
  ["JAVA_TOOL_OPTIONS", "JAVA_TOOL_OPTIONS"],
  ["JDK_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"],
  ["PERL5OPT", "PERL5OPT"],
  ["RUBYOPT", "RUBYOPT"],
  ["BUN_OPTIONS", "BUN_OPTIONS"],
  ["NODE_TLS_REJECT_UNAUTHORIZED", "NODE_TLS_REJECT_UNAUTHORIZED"],
  ["HOME", "HOME"],
  ["XDG_CONFIG_HOME", "XDG_CONFIG_HOME"],
  ["CLAUDE_CONFIG_DIR", "CLAUDE_CONFIG_DIR"],
  ["CODEX_HOME", "CODEX_HOME"],
  ["ZDOTDIR", "ZDOTDIR"],
  ["CARGO_TARGET_*", "CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUNNER"],
  ["*_INDEX", "UV_INDEX"],
  ["*_INDEX_URL", "UV_EXTRA_INDEX_URL"],
  ["*_FIND_LINKS", "UV_FIND_LINKS"],
  ["*_FIND_LINKS", "PIP_FIND_LINKS"],
  ["*_REGISTRY", "BUN_CONFIG_REGISTRY"],
  ["*_SERVER", "YARN_NPM_REGISTRY_SERVER"],
  ["*_SERVER", "RUSTUP_DIST_SERVER"],
  ["*_OPTS", "JAVA_OPTS"],
  ["*_OPTS", "GRADLE_OPTS"],
  ["*_OPTS", "MAVEN_OPTS"],
  ["*_OPTIONS", "DENO_OPTIONS"],
  ["*_HOME", "CARGO_HOME"],
  ["*_DIR", "GNUPG_DIR"],
  ["*_PROXY", "HTTPS_PROXY"],
  ["*_BASE_URL", "ANTHROPIC_BASE_URL"],
  ["*_API_URL", "OPENAI_API_URL"],
  ["NODE_OPTIONS", "NODE_OPTIONS"],
  ["LD_*", "LD_PRELOAD"],
  ["PATH", "PATH"],
  ["GIT_*", "GIT_SSH_COMMAND"],
  ["PAPERCLIP_*", "PAPERCLIP_API_URL"],
  ["NODE_EXTRA_CA_CERTS", "NODE_EXTRA_CA_CERTS"],
  ["SSL_CERT_*", "SSL_CERT_FILE"],
  ["*_CA_BUNDLE", "REQUESTS_CA_BUNDLE"],
  ["DYLD_*", "DYLD_INSERT_LIBRARIES"],
  ["BASH_ENV", "BASH_ENV"],
  ["ENV", "ENV"],
  ["PYTHON*", "PYTHONPATH"],
  ["*_ENDPOINT", "OTEL_EXPORTER_OTLP_ENDPOINT"],
  ["*_HOST", "DOCKER_HOST"],
] as const;

verifies("action-catalog.paperclip-bind-variable", () => {
  describe("paperclip.bind-secret@1's variable", () => {
    for (const [entry, variable] of deniedVariables) {
      it(`refuses ${variable}, under ${entry}`, () => {
        expect(parse(definition.parameters, { ...parameters, variable }).ok).toBe(false);
      });
    }

    it("takes a key's own name, also one that only starts like a denied one", () => {
      for (const variable of [
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "GITHUB_TOKEN",
        "PATHFINDER_KEY",
        "HOSTNAME_KEY",
        "ENVIRONMENT_KEY",
        "HOME_ASSISTANT_TOKEN",
        "EDITOR_KEY",
      ]) {
        expect(parse(definition.parameters, { ...parameters, variable }).ok).toBe(true);
      }
    });

    for (const variable of [
      "STRIPE_KEY",
      "AWS_ACCESS_KEY_ID",
      "SLACK_TOKEN",
      "WEBHOOK_SECRET",
      "DATABASE_PASSWORD",
      "GITHUB_PAT",
    ]) {
      it(`takes ${variable}, a name with an allowed ending`, () => {
        expect(parse(definition.parameters, { ...parameters, variable }).ok).toBe(true);
      });
    }

    for (const variable of [
      "OPENCODE_CONFIG",
      "OPENCODE_CONFIG_CONTENT",
      "AZURE_API_BASE",
      "RUSTFLAGS",
      "GOFLAGS",
      "RUSTC_WRAPPER",
      "MY_TOKEN_FILE",
    ]) {
      it(`refuses ${variable}, a name without an allowed ending`, () => {
        expect(parse(definition.parameters, { ...parameters, variable }).ok).toBe(false);
      });
    }

    it("refuses a bare ending, since a name starts with a letter", () => {
      expect(parse(definition.parameters, { ...parameters, variable: "_KEY" }).ok).toBe(false);
    });

    it("still refuses a denied name that has an allowed ending", () => {
      expect(parse(definition.parameters, { ...parameters, variable: "GIT_TOKEN" }).ok).toBe(false);
    });

    it("keeps the length cap of 64 for an allowed name", () => {
      const longest = `A${"B".repeat(59)}_KEY`;
      expect(parse(definition.parameters, { ...parameters, variable: longest }).ok).toBe(true);
      expect(parse(definition.parameters, { ...parameters, variable: `${longest}X_KEY` }).ok).toBe(
        false,
      );
    });

    it("refuses those names as the variable only, not as the secret's own name", () => {
      expect(parse(definition.parameters, { ...parameters, name: "DOCKER_HOST" }).ok).toBe(true);
    });
  });
});
