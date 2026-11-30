import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { FolderDefinitionStore } from "@halonicjs/adapter-fs-node";
import { verifies } from "@halonicjs/testing-spec";
import { type LoadedWorkspace, loadWorkspace } from "@halonicjs/workspace";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { workspaceNoticeFacts } from "./notice-facts.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "halonic-notice-facts-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const workflow = `id: support-reply
name: Support reply
initial: sent
states:
  sent:
    type: final
`;

const routine =
  "id: check\nname: Check\ntrigger: { every: 10m }\nrun: { workflow: support-reply }\n";

async function workspaceOf(settings: string): Promise<LoadedWorkspace> {
  const all = {
    "workspace.yaml": `id: acme\nname: Acme\n${settings}`,
    "hubs/support/hub.yaml": "id: support\nname: Support\n",
    "hubs/support/workflows/support-reply.workflow.yaml": workflow,
    "hubs/support/workflows/routines/check.routine.yaml": routine,
  };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return loadWorkspace(new FolderDefinitionStore(root, "./acme"));
}

describe("the names and budget a served workspace gives its notices list", () => {
  verifies("cli.commands.serve.notice-facts", () => {
    it("names a routine by its key and a hub's workflow by its id", async () => {
      const workspace = await workspaceOf("");
      const facts = await workspaceNoticeFacts(async () => workspace)();
      expect(facts.routineName("support/check")).toBe("Check");
      expect(facts.routineName("support/gone")).toBeUndefined();
      expect(facts.workflowName("support", "support-reply")).toBe("Support reply");
      expect(facts.workflowName("support", "gone")).toBeUndefined();
    });

    it("gives the monthly budget and its currency, EUR when the workspace gives none", async () => {
      const withBudget = await workspaceOf("budget: { monthly: 50, currency: USD }\n");
      const given = await workspaceNoticeFacts(async () => withBudget)();
      expect([given.monthlyBudget, given.currency]).toEqual([50, "USD"]);
      const without = await workspaceOf("");
      const none = await workspaceNoticeFacts(async () => without)();
      expect([none.monthlyBudget, none.currency]).toEqual([undefined, "EUR"]);
    });

    it("reads the live version at every request", async () => {
      let workspace = await workspaceOf("budget: { monthly: 50 }\n");
      const facts = workspaceNoticeFacts(async () => workspace);
      expect((await facts()).monthlyBudget).toBe(50);
      workspace = await workspaceOf("budget: { monthly: 80 }\n");
      expect((await facts()).monthlyBudget).toBe(80);
    });
  });
});
