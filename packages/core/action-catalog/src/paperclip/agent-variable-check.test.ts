import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { isAllowedAgentVariable, isKeyShapedVariable } from "../agent-variables.ts";
import { deniedVariables } from "./denied-variables.test-helper.ts";

// Written out, not read from `plainAgentSettings`, so a longer list fails here (HAL-22020).
const plainSettings = ["TZ", "LANG", "LC_ALL", "LOG_LEVEL", "NO_COLOR", "FORCE_COLOR", "CI"];

verifies("action-catalog.agent-variable-check", () => {
  describe("isAllowedAgentVariable", () => {
    it("allows a name that ends like a key, in any case", () => {
      for (const name of [
        "ACME_API_KEY",
        "acme_deploy_token",
        "ACME_KEY_ID",
        "ACME_SECRET",
        "ACME_PASSWORD",
        "ACME_PAT",
      ]) {
        expect(isAllowedAgentVariable(name), name).toBe(true);
      }
    });

    it("allows each plain setting a hire needs, in any case", () => {
      for (const name of [...plainSettings, "log_level"]) {
        expect(isAllowedAgentVariable(name), name).toBe(true);
      }
    });

    it("refuses a name that is neither key-shaped nor a plain setting", () => {
      for (const name of ["ACME_REGION", "ACME_MODEL", "GIT_SSH", "DEBUG", "ACME_TOKENS"]) {
        expect(isAllowedAgentVariable(name), name).toBe(false);
      }
    });

    it("refuses a key-shaped name on the deny list, in any case", () => {
      for (const name of [
        "PAPERCLIP_API_KEY",
        "PAPERCLIP_AGENT_PRIVATE_KEY",
        "NPM_CONFIG_AUTH_TOKEN",
        "npm_config_auth_token",
      ]) {
        expect(isAllowedAgentVariable(name), name).toBe(false);
        expect(isKeyShapedVariable(name), name).toBe(false);
      }
    });

    it("refuses every golden name of the deny list", () => {
      for (const [, name] of deniedVariables) {
        expect(isAllowedAgentVariable(name), name).toBe(false);
        expect(isKeyShapedVariable(name), name).toBe(false);
      }
    });
  });

  describe("isKeyShapedVariable", () => {
    it("takes a name that ends like a key, in any case", () => {
      for (const name of ["ACME_API_KEY", "acme_deploy_token"]) {
        expect(isKeyShapedVariable(name), name).toBe(true);
      }
    });

    it("refuses each plain setting and a name that isn't key-shaped", () => {
      for (const name of [...plainSettings, "log_level", "ACME_REGION", "ACME_TOKENS"]) {
        expect(isKeyShapedVariable(name), name).toBe(false);
      }
    });
  });
});
