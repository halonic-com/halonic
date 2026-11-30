import { MemoryDefinitionStore } from "@halonicjs/adapter-memory";
import { verifies } from "@halonicjs/testing-spec";
import { loadWorkspace } from "@halonicjs/workspace";
import { describe, expect, it } from "vitest";
import { runLoadsOf } from "./routine-run-files.ts";

/** One step that runs `agent`, then the final step. */
function workflowFile(id: string, step: string): string {
  return `id: ${id}\nname: ${id}\ninitial: first\nstates:\n  first:\n${step}    on:\n      - to: done\n  done:\n    type: final\n`;
}

/**
 * Acme's hub `support`: `reply` runs `writer`, whose subagent is `checker`, and calls `triage`,
 * which runs `sorter`; `clerk` and `weekly` are the hub's other agent and workflow.
 */
const acme: Record<string, string> = {
  "workspace.yaml": "id: acme\nname: Acme\n",
  "models.yaml": "aliases: {}\n",
  "hubs/support/hub.yaml": "id: support\nname: Support\n",
  "hubs/billing/hub.yaml": "id: billing\nname: Billing\n",
  "hubs/support/agents/writer.agent.yaml":
    "id: writer\nname: Writer\ninstructions: Write.\nsubagents: [checker]\n",
  "hubs/support/agents/checker.agent.yaml": "id: checker\nname: Checker\ninstructions: Check.\n",
  "hubs/support/agents/sorter.agent.yaml": "id: sorter\nname: Sorter\ninstructions: Sort.\n",
  "hubs/support/agents/clerk.agent.yaml": "id: clerk\nname: Clerk\ninstructions: File.\n",
  "hubs/support/workflows/reply.workflow.yaml": `id: reply\nname: Reply\ninitial: draft\nstates:\n  draft:\n    agent: writer\n    on:\n      - to: sort\n  sort:\n    type: workflow\n    workflow: triage\n    on:\n      - to: done\n  done:\n    type: final\n`,
  "hubs/support/workflows/triage.workflow.yaml": workflowFile("triage", "    agent: sorter\n"),
  "hubs/support/workflows/weekly.workflow.yaml": workflowFile("weekly", "    agent: clerk\n"),
};

const loadsOf = async (target: Parameters<typeof runLoadsOf>[1]) =>
  runLoadsOf(await loadWorkspace(new MemoryDefinitionStore(acme, "memory:acme")), target);

verifies("studio.workspace-routines-make-live", () => {
  describe("runLoadsOf", () => {
    it("names the workflow's own file, the workflows it calls, their agents and subagents", async () => {
      const loads = await loadsOf({ kind: "workflow", hubId: "support", id: "reply", input: "{}" });
      const used = Object.keys(acme).filter(loads);
      expect(used).toEqual([
        "workspace.yaml",
        "models.yaml",
        "hubs/support/hub.yaml",
        "hubs/support/agents/writer.agent.yaml",
        "hubs/support/agents/checker.agent.yaml",
        "hubs/support/agents/sorter.agent.yaml",
        "hubs/support/workflows/reply.workflow.yaml",
        "hubs/support/workflows/triage.workflow.yaml",
      ]);
    });

    it("leaves out routines, tests, files no kind places and another hub's files", async () => {
      const loads = await loadsOf({ kind: "workflow", hubId: "support", id: "reply", input: "{}" });
      expect(loads("hubs/support/workflows/routines/daily.routine.yaml")).toBe(false);
      expect(loads("hubs/support/README.md")).toBe(false);
      expect(loads("hubs/billing/hub.yaml")).toBe(false);
    });

    it("names an agent target's own file", async () => {
      const loads = await loadsOf({
        kind: "agent",
        hubId: "support",
        id: "clerk",
        prompt: "File.",
      });
      expect(loads("hubs/support/agents/clerk.agent.yaml")).toBe(true);
      expect(loads("hubs/support/agents/writer.agent.yaml")).toBe(false);
    });

    it("names an agent target's subagents", async () => {
      const loads = await loadsOf({
        kind: "agent",
        hubId: "support",
        id: "writer",
        prompt: "Write.",
      });
      expect(loads("hubs/support/agents/checker.agent.yaml")).toBe(true);
      expect(loads("hubs/support/agents/sorter.agent.yaml")).toBe(false);
    });
  });
});
