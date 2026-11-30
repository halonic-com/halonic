import { MemoryDefinitionStore } from "@halonicjs/adapter-memory";
import type { VcsChange } from "@halonicjs/ports";
import type { Version } from "@halonicjs/studio-feature-source-control/api";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { WorkspaceLiveness } from "../changes/workspace-liveness.ts";
import { setup, weekly, weeklyFile } from "./workspace-routines.test-helper.ts";

/** The workspace's last version, which holds only acme's `analyst`. */
const version: Version = {
  id: "a".repeat(40),
  name: "Analyst",
  notes: "",
  author: "Acme",
  at: Date.parse("2026-11-18T10:42:00Z"),
  files: ["hubs/acme/agents/analyst.agent.yaml"],
};
const untracked = (path: string): VcsChange => ({ path, status: "untracked", staged: false });

verifies("studio.workspace-routines-make-live", () => {
  it("opens Create version with only the routine's own file, and answers what it answered", async () => {
    const opened: (readonly string[])[] = [];
    const names: (string | undefined)[] = [];
    const { host } = setup({
      versionDialog: async (paths, options) => {
        opened.push(paths);
        names.push(options?.name);
        return opened.length === 1 ? "made" : "cancelled";
      },
    });
    expect(await host.makeLive?.(weekly, { name: "Weekly report" })).toBe("made");
    expect(await host.makeLive?.({ hubId: null, id: "daily" })).toBe("cancelled");
    expect(names).toEqual(["Weekly report", undefined]);
    expect(opened).toEqual([
      ["hubs/acme/workflows/routines/weekly-report.routine.yaml"],
      ["workflows/routines/daily.routine.yaml"],
    ]);
  });

  it("opens Create version with the items the workspace gives for the routine's file", async () => {
    const opened: (readonly string[])[] = [];
    const asked: string[] = [];
    const { host } = setup({
      versionDialog: async (paths) => {
        opened.push(paths);
        return "made";
      },
      makeLivePaths: async (path) => {
        asked.push(path);
        return [path, "hubs/acme/workflows/reply.workflow.yaml"];
      },
    });
    expect(await host.makeLive?.(weekly)).toBe("made");
    expect(asked).toEqual(["hubs/acme/workflows/routines/weekly-report.routine.yaml"]);
    expect(opened).toEqual([
      [
        "hubs/acme/workflows/routines/weekly-report.routine.yaml",
        "hubs/acme/workflows/reply.workflow.yaml",
      ],
    ]);
  });

  // Both cases of HAL-22233: Run now's run reads the newest version, so the version Make live
  // creates holds what the routine's run loads that no version has yet.
  describe("once the workspace has a version", () => {
    const routine = "hubs/acme/workflows/routines/briefing.routine.yaml";
    const workflow = "hubs/acme/workflows/brief.workflow.yaml";
    const files = {
      [routine]: weeklyFile.replace(
        "  agent: analyst\n  prompt: Write the report.",
        "  workflow: brief",
      ),
      [workflow]: `id: brief\nname: Brief\ninitial: write\nstates:\n  write:\n    agent: analyst\n    on:\n      - to: done\n  done:\n    type: final\n`,
    };

    /** Make live's items for `briefing` where `changed` are the changes since the last version. */
    async function makeLiveItems(changed: readonly VcsChange[], hub: Record<string, string> = {}) {
      const opened: (readonly string[])[] = [];
      const liveness = new WorkspaceLiveness({
        history: {
          read: async () => ({ kind: "ready", changes: [...changed] }),
          readHistory: async () => [version],
          readTexts: async () => ({ before: null, after: null }),
        },
        saved: new MemoryDefinitionStore({}),
      });
      const { host } = setup(
        {
          versionDialog: async (paths) => {
            opened.push(paths);
            return "made";
          },
          makeLivePaths: (path, runLoads) => liveness.makeLivePaths(path, runLoads),
        },
        [],
        { ...files, ...hub },
      );
      expect(await host.makeLive?.({ hubId: "acme", id: "briefing" })).toBe("made");
      return opened[0];
    }

    it("holds the new workflow and hub when the last version holds only the routine's agent", async () => {
      const items = await makeLiveItems([
        untracked("hubs/acme/hub.yaml"),
        untracked("hubs/beta/hub.yaml"),
        untracked("hubs/acme/workflows/reply.workflow.yaml"),
        untracked("hubs/acme/workflows/routines/weekly-report.routine.yaml"),
        untracked(workflow),
        untracked(routine),
      ]);
      expect(items).toEqual([routine, "hubs/acme/hub.yaml", workflow]);
    });

    it("holds a new workflow and its new agent, but not a changed agent it runs that a version has", async () => {
      const writer = "hubs/acme/agents/writer.agent.yaml";
      const items = await makeLiveItems(
        [
          { path: "hubs/acme/agents/analyst.agent.yaml", status: "modified", staged: false },
          untracked(writer),
          untracked(workflow),
          untracked(routine),
        ],
        {
          // `brief` runs `writer`, then `analyst`, so the run loads the changed `analyst` too.
          [workflow]: `id: brief\nname: Brief\ninitial: write\nstates:\n  write:\n    agent: writer\n    on:\n      - to: check\n  check:\n    agent: analyst\n    on:\n      - to: done\n  done:\n    type: final\n`,
          [writer]: "id: writer\nname: Writer\nmodel: fast\ninstructions: Write.\n",
        },
      );
      expect(items).toEqual([routine, writer, workflow]);
    });

    // HAL-22310: the new `writer` uses the alias `fast`, which only the saved `models.yaml` has.
    it("holds a changed models.yaml a version has when a new agent goes in, but not without one", async () => {
      const writer = "hubs/acme/agents/writer.agent.yaml";
      const models = { path: "models.yaml", status: "modified", staged: false } as const;
      const writerRuns = {
        [workflow]: `id: brief\nname: Brief\ninitial: write\nstates:\n  write:\n    agent: writer\n    on:\n      - to: done\n  done:\n    type: final\n`,
        [writer]: "id: writer\nname: Writer\nmodel: fast\ninstructions: Write.\n",
      };
      const withNew = await makeLiveItems(
        [models, untracked(writer), untracked(workflow), untracked(routine)],
        writerRuns,
      );
      expect(withNew).toEqual([routine, "models.yaml", writer, workflow]);

      const withoutNew = await makeLiveItems([models, untracked(routine)]);
      expect(withoutNew).toEqual([routine]);
    });
  });

  it("has no Make live where the app can't open Create version", () => {
    expect(setup().host.makeLive).toBeUndefined();
  });
});
