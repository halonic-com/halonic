import { reachIsDenied } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { agentAda, agentBo, me } from "./acme-data.test-helper.ts";
import { secretProposalToItem } from "./board-request-items.ts";
import { approvalToItem, cardToItem } from "./cards.ts";
import { PaperclipIds } from "./ids.ts";
import { joinReach } from "./risky-reach.ts";

const context = {
  ids: new PaperclipIds("acme"),
  agentNames: new Map([
    [agentAda, "Ada"],
    [agentBo, "Bo"],
  ]),
  userId: me,
};

function binding(configPath: unknown, named = true) {
  return {
    id: "5e000000-0000-4000-8000-000000000001",
    status: "pending",
    proposedByAgentId: agentAda,
    createdAt: "2026-11-27T09:40:00.000Z",
    kind: "binding",
    ...(named ? { secretName: "Acme deploy token" } : {}),
    target: { id: agentBo, name: "Bo" },
    ...(configPath === undefined ? {} : { configPath }),
  };
}

function card(configPath: string) {
  return {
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
        configPath,
      },
    },
    createdAt: "2026-11-27T09:50:00.000Z",
  };
}

function hire(adapterConfig: unknown): Record<string, unknown> {
  return {
    id: "a0000000-0000-4000-8000-000000000001",
    type: "hire_agent",
    status: "pending",
    requestedByAgentId: agentAda,
    payload: { name: "Iris", adapterType: "process", adapterConfig },
    createdAt: "2026-11-27T09:30:00.000Z",
  };
}

const unreadablePaths = [
  "env[NODE_OPTIONS]",
  "adapterConfig.env.NODE_OPTIONS",
  "env.",
  "env.ACME.TOKEN",
  "env.1_TOKEN",
  "env/ACME_DEPLOY_TOKEN",
  " env.ACME_DEPLOY_TOKEN",
];

verifies("paperclip-client.risky-reach-unreadable", () => {
  describe("a risky approve whose variable can't be read", () => {
    it("fails closed on a binding proposal whose setting path isn't env.<NAME>", () => {
      for (const configPath of unreadablePaths) {
        const item = secretProposalToItem(context, binding(configPath));
        expect(item?.reach?.envUnreadable, configPath).toBe(true);
        expect(item?.reach?.secret?.name, configPath).toBe("Acme deploy token");
        expect(item?.reach?.secret?.denied, configPath).toBe(true);
        expect(reachIsDenied(item?.reach), configPath).toBe(true);
        const unnamed = secretProposalToItem(context, binding(configPath, false));
        expect(unnamed?.reach, configPath).toEqual({ agent: "Bo", envUnreadable: true });
      }
    });

    it("fails closed on a binding proposal without a setting path, or with one that isn't text", () => {
      for (const configPath of [undefined, 7, ["env", "ACME_DEPLOY_TOKEN"]]) {
        const item = secretProposalToItem(context, binding(configPath));
        expect(item?.reach?.envUnreadable, String(configPath)).toBe(true);
      }
    });

    it("fails closed on a proposal card whose setting path isn't env.<NAME>", () => {
      for (const configPath of unreadablePaths) {
        const item = cardToItem(context, "t0000000-0000-4000-8000-000000000001", card(configPath));
        expect(item?.reach?.envUnreadable, configPath).toBe(true);
        expect(item?.reach?.secret?.denied, configPath).toBe(true);
        expect(reachIsDenied(item?.reach), configPath).toBe(true);
      }
    });

    it("reads a setting path that is exactly env.<NAME>", () => {
      const item = secretProposalToItem(context, binding("env.ACME_DEPLOY_TOKEN"));
      expect(item?.reach).not.toHaveProperty("envUnreadable");
      expect(reachIsDenied(item?.reach)).toBe(false);
    });

    it("fails closed on a hire whose adapterConfig isn't an object", () => {
      for (const adapterConfig of [
        "env.NODE_OPTIONS=--require ./x.js",
        ["NODE_OPTIONS"],
        null,
        7,
      ]) {
        const item = approvalToItem(context, hire(adapterConfig), undefined);
        expect(item?.reach, JSON.stringify(adapterConfig)).toEqual({
          agent: "Iris",
          adapter: "process",
          envUnreadable: true,
        });
        expect(reachIsDenied(item?.reach)).toBe(true);
      }
      const without = approvalToItem(context, hire(undefined), undefined);
      expect(without?.reach).toEqual({ agent: "Iris", adapter: "process" });
    });

    it("fails closed on an agent join whose agentDefaultsPayload isn't an object", () => {
      for (const agentDefaultsPayload of ["NODE_OPTIONS=--require ./x.js", ["env"], 7]) {
        const reach = joinReach({ requestType: "agent", agentName: "Cy", agentDefaultsPayload });
        expect(reach, JSON.stringify(agentDefaultsPayload)).toEqual({
          agent: "Cy",
          envUnreadable: true,
        });
      }
      expect(joinReach({ requestType: "agent", agentName: "Cy" })).toEqual({ agent: "Cy" });
    });

    it("reads a join without defaults as Paperclip sends it, agentDefaultsPayload null, as no variables", () => {
      // The shape Paperclip 2026.1117.0 returns for an invite accepted without defaults
      // (HAL-22371).
      const reach = joinReach({
        requestType: "agent",
        agentName: "Acme Visitor",
        adapterType: null,
        agentDefaultsPayload: null,
      });
      expect(reach).toEqual({ agent: "Acme Visitor" });
      expect(reachIsDenied(reach)).toBe(false);
    });
  });
});
