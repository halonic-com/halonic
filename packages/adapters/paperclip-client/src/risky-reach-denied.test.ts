import { inboxItemFits, reachIsDenied } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { agentAda, agentBo, me } from "./acme-data.test-helper.ts";
import { secretProposalToItem } from "./board-request-items.ts";
import { approvalToItem, cardToItem } from "./cards.ts";
import { PaperclipIds } from "./ids.ts";
import { hireReach, joinReach } from "./risky-reach.ts";

const context = {
  ids: new PaperclipIds("acme"),
  agentNames: new Map([
    [agentAda, "Ada"],
    [agentBo, "Bo"],
  ]),
  userId: me,
};

function hire(env: unknown): Record<string, unknown> {
  return {
    id: "a0000000-0000-4000-8000-000000000001",
    type: "hire_agent",
    status: "pending",
    requestedByAgentId: agentAda,
    payload: { name: "Iris", adapterType: "process", adapterConfig: { env } },
    createdAt: "2026-11-27T09:30:00.000Z",
  };
}

function binding(configPath: string, named = true) {
  return {
    id: "5e000000-0000-4000-8000-000000000001",
    status: "pending",
    proposedByAgentId: agentAda,
    createdAt: "2026-11-27T09:40:00.000Z",
    kind: "binding",
    ...(named ? { secretName: "Acme deploy token" } : {}),
    target: { id: agentBo, name: "Bo" },
    configPath,
  };
}

verifies("paperclip-client.risky-reach-denied", () => {
  describe("row C5's deny list in what a risky approve reaches", () => {
    it("marks a binding proposal whose setting path is env.NODE_OPTIONS as denied", () => {
      const item = secretProposalToItem(context, binding("env.NODE_OPTIONS"));
      expect(item?.reach?.secret).toEqual({
        name: "Acme deploy token",
        settingPath: "env.NODE_OPTIONS",
        denied: true,
      });
      expect(item !== undefined && inboxItemFits(item)).toBe(true);
      expect(reachIsDenied(item?.reach)).toBe(true);
      const allowed = secretProposalToItem(context, binding("env.ACME_DEPLOY_TOKEN"));
      expect(reachIsDenied(allowed?.reach)).toBe(false);
    });

    it("fails closed on a denied setting path without a secret's name", () => {
      const item = secretProposalToItem(context, binding("env.LD_PRELOAD", false));
      expect(item?.reach).toEqual({ agent: "Bo", envUnreadable: true });
    });

    it("marks a card whose Accept binds a secret as a denied variable", () => {
      const card = {
        id: "c0000000-0000-4000-8000-000000000001",
        kind: "request_confirmation",
        status: "pending",
        createdByAgentId: agentAda,
        payload: {
          version: 1,
          prompt: "Give Bo the deploy token?",
          secretProposal: {
            targetAgentName: "Bo",
            sourceSecretLabel: "Acme deploy token",
            configPath: "env.node_options",
          },
        },
        createdAt: "2026-11-27T09:50:00.000Z",
      };
      const item = cardToItem(context, "t0000000-0000-4000-8000-000000000001", card);
      expect(item?.reach?.secret?.denied).toBe(true);
    });

    it("marks a binding proposal or a card whose variable isn't key-shaped as denied", () => {
      for (const configPath of ["env.ACME_REGION", "env.TZ", "env.lc_all", "env.ACME_TOKENS"]) {
        const item = secretProposalToItem(context, binding(configPath));
        expect(item?.reach?.secret?.denied, configPath).toBe(true);
        expect(reachIsDenied(item?.reach), configPath).toBe(true);
      }
      const card = cardToItem(context, "t0000000-0000-4000-8000-000000000001", {
        id: "c0000000-0000-4000-8000-000000000002",
        kind: "request_confirmation",
        status: "pending",
        createdByAgentId: agentAda,
        payload: {
          version: 1,
          prompt: "Give Bo the region?",
          secretProposal: {
            targetAgentName: "Bo",
            sourceSecretLabel: "Acme region",
            configPath: "env.ACME_REGION",
          },
        },
        createdAt: "2026-11-27T09:55:00.000Z",
      });
      expect(card?.reach?.secret).toEqual({
        name: "Acme region",
        settingPath: "env.ACME_REGION",
        denied: true,
      });
      expect(reachIsDenied(card?.reach)).toBe(true);
      const unnamed = secretProposalToItem(context, binding("env.ACME_REGION", false));
      expect(unnamed?.reach).toEqual({ agent: "Bo", envUnreadable: true });
    });

    it("marks a hire's plain setting that binds a secret as denied", () => {
      for (const type of ["secret_ref", "user_secret_ref"]) {
        const item = approvalToItem(context, hire({ LC_ALL: { type } }), undefined);
        expect(item?.reach?.env, type).toEqual([
          { name: "LC_ALL", bindsSecret: true, denied: true },
        ]);
        expect(reachIsDenied(item?.reach), type).toBe(true);
      }
    });

    it("marks a hire's or a join's plain value under a key-shaped name as denied", () => {
      const env = { OPENAI_API_KEY: { type: "plain" }, ANTHROPIC_API_KEY: "made-up" };
      const item = approvalToItem(context, hire(env), undefined);
      expect(item?.reach?.env).toEqual([
        { name: "OPENAI_API_KEY", bindsSecret: false, denied: true },
        { name: "ANTHROPIC_API_KEY", bindsSecret: false, denied: true },
      ]);
      expect(reachIsDenied(item?.reach)).toBe(true);
      const reach = joinReach({
        requestType: "agent",
        agentName: "Cy",
        agentDefaultsPayload: { env: { ACME_TOKEN: "made-up" } },
      });
      expect(reach?.env).toEqual([{ name: "ACME_TOKEN", bindsSecret: false, denied: true }]);
    });

    it("marks a hire's denied variables, plain or secret, and names them first", () => {
      const many = Object.fromEntries(
        Array.from({ length: 120 }, (_, index) => [`ACME_${index}_TOKEN`, { type: "secret_ref" }]),
      );
      const env = { ...many, LD_PRELOAD: { type: "plain" }, ACME_HOST: { type: "secret_ref" } };
      const item = approvalToItem(context, hire(env), undefined);
      expect(item?.reach?.env?.slice(0, 2)).toEqual([
        { name: "LD_PRELOAD", bindsSecret: false, denied: true },
        { name: "ACME_HOST", bindsSecret: true, denied: true },
      ]);
      expect(item?.reach?.env?.[2]).toEqual({ name: "ACME_0_TOKEN", bindsSecret: true });
      expect(item?.reach).not.toHaveProperty("envUnreadable");
      expect(item !== undefined && inboxItemFits(item)).toBe(true);
      expect(reachIsDenied(item?.reach)).toBe(true);
    });

    it("marks a hire that sets a tool's config, wrapper or flag variable as denied", () => {
      for (const name of [
        "OPENCODE_CONFIG_CONTENT",
        "AZURE_API_BASE",
        "RUSTC_WRAPPER",
        "RUSTFLAGS",
      ]) {
        const item = approvalToItem(context, hire({ [name]: { type: "plain" } }), undefined);
        expect(item?.reach?.env, name).toEqual([{ name, bindsSecret: false, denied: true }]);
        expect(reachIsDenied(item?.reach), name).toBe(true);
      }
    });

    it("marks a hire that sets a build tool, a bash function or a download mirror as denied", () => {
      for (const name of [
        "BASH_FUNC_git%%",
        "GOAUTH",
        "GOCACHEPROG",
        "TARGET_CC",
        "CC_x86_64_unknown_linux_gnu",
        "PKG_CONFIG",
      ]) {
        const item = approvalToItem(context, hire({ [name]: { type: "plain" } }), undefined);
        expect(item?.reach?.env, name).toEqual([{ name, bindsSecret: false, denied: true }]);
        expect(reachIsDenied(item?.reach), name).toBe(true);
      }
    });

    it("marks an agent join's denied default variables", () => {
      const reach = joinReach({
        requestType: "agent",
        agentName: "Cy",
        agentDefaultsPayload: { env: { NODE_OPTIONS: "--require ./x.js" } },
      });
      expect(reach?.env).toEqual([{ name: "NODE_OPTIONS", bindsSecret: false, denied: true }]);
    });

    it("marks a hire's variable that is neither key-shaped nor a plain setting as denied", () => {
      for (const name of ["ACME_REGION", "ACME_MODEL", "GIT_SSH", "DEBUG"]) {
        const item = approvalToItem(context, hire({ [name]: { type: "plain" } }), undefined);
        expect(item?.reach?.env, name).toEqual([{ name, bindsSecret: false, denied: true }]);
        expect(reachIsDenied(item?.reach), name).toBe(true);
      }
    });

    it("marks a hire's key-shaped variable on the deny list as denied, in any case", () => {
      for (const name of [
        "PAPERCLIP_API_KEY",
        "PAPERCLIP_AGENT_PRIVATE_KEY",
        "npm_config_auth_token",
      ]) {
        const item = approvalToItem(context, hire({ [name]: { type: "secret_ref" } }), undefined);
        expect(item?.reach?.env, name).toEqual([{ name, bindsSecret: true, denied: true }]);
        expect(reachIsDenied(item?.reach), name).toBe(true);
      }
    });

    it("takes a hire's key-shaped variables and plain settings", () => {
      const env = {
        ACME_API_KEY: { type: "secret_ref" },
        TZ: "Europe/Amsterdam",
        LOG_LEVEL: "info",
      };
      const item = approvalToItem(context, hire(env), undefined);
      expect(item?.reach?.env).toEqual([
        { name: "ACME_API_KEY", bindsSecret: true },
        { name: "TZ", bindsSecret: false },
        { name: "LOG_LEVEL", bindsSecret: false },
      ]);
      expect(reachIsDenied(item?.reach)).toBe(false);
    });

    it("marks an agent join's default variable that isn't allowed as denied", () => {
      const reach = joinReach({
        requestType: "agent",
        agentName: "Cy",
        agentDefaultsPayload: { env: { ACME_TOKEN: { type: "secret_ref" }, ACME_REGION: "eu" } },
      });
      expect(reach?.env).toEqual([
        { name: "ACME_REGION", bindsSecret: false, denied: true },
        { name: "ACME_TOKEN", bindsSecret: true },
      ]);
      expect(reachIsDenied(reach)).toBe(true);
    });

    it("fails closed on variables it can't read as names", () => {
      for (const env of ["NODE_OPTIONS=--require ./x.js", ["NODE_OPTIONS"], 7, null]) {
        expect(hireReach({ name: "Iris", adapterConfig: { env } })?.envUnreadable).toBe(true);
      }
      expect(hireReach({ name: "Iris", adapterConfig: {} })).toEqual({ agent: "Iris" });
    });

    it("fails closed when more denied names than the limit leave one out", () => {
      const env = Object.fromEntries(
        Array.from({ length: 101 }, (_, index) => [`ACME_${index}_HOST`, "x"]),
      );
      const reach = hireReach({ adapterConfig: { env } });
      expect(reach?.env).toHaveLength(100);
      expect(reach?.envUnreadable).toBe(true);
    });
  });
});
