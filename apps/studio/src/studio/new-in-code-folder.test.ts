import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import type { DefinitionSource } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { type FolderLayout, filesOf, loadWorkspace } from "@halonicjs/workspace";
import { describe, expect, it } from "vitest";
import { WorkspaceAgents } from "../agents/workspace-agents.ts";
import { WorkspaceNewCollection } from "../library/workspace-new-collection.ts";
import { WorkspaceNewSkill } from "../library/workspace-new-skill.ts";
import { WorkspaceRoutines } from "../routines/workspace-routines.ts";
import { WorkspaceWorkflows } from "../workflows/workspace-workflows.ts";

const acmeAgent = "id: analyst\nname: Analyst\nmodel: fast\ninstructions: Report.\n";

/**
 * An acme folder in memory with `files`, as the kernel's files keep it, and the changes made to
 * it; a code folder has its code at the root and no `workspace.yaml` there.
 */
function folderWith(layout: FolderLayout, files: Record<string, string> = {}) {
  const store: Record<string, string> = {
    ...(layout === "code-folder"
      ? { "src/index.ts": "export {};\n" }
      : { "workspace.yaml": "id: acme\nname: Acme\n" }),
    ...files,
  };
  const changes: Record<string, string | null>[] = [];
  const source: DefinitionSource = {
    location: "memory:acme",
    list: async (dir) =>
      Object.keys(store).filter((path) => dir === undefined || path.startsWith(`${dir}/`)),
    read: async (path) => store[path] ?? null,
    version: async () => "memory",
  };
  return {
    store,
    changes,
    layout,
    /** Loads the folder as `folderLayoutOf` would, the way the engine and the lists read it. */
    load: () =>
      layout === "code-folder"
        ? loadWorkspace(source, { layout, digest: webCryptoDigest })
        : loadWorkspace(source),
    files: {
      read: async (path: string) => store[path] ?? null,
      list: async (dir: string) =>
        Object.keys(store)
          .filter((path) => path.startsWith(`${dir}/`))
          .sort(),
      change: (_label: string, made: Record<string, string | null>) => {
        changes.push(made);
        for (const [path, text] of Object.entries(made)) {
          if (text === null) delete store[path];
          else store[path] = text;
        }
      },
      undo: () => false,
      step: 0,
      pending: {},
    },
    onChange: () => () => undefined,
    runs: { list: async () => [], subscribe: () => () => undefined, log: async () => [] },
  };
}

verifies("studio.new-in-code-folder", () => {
  describe("in a code folder", () => {
    it("writes the first agent and the Default hub under .halonic/, where the load finds them", async () => {
      const folder = folderWith("code-folder");
      const host = new WorkspaceAgents(folder);

      const ref = await host.create({ name: "Clerk", hubId: "default" });

      expect(ref).toEqual({ hubId: "default", id: "clerk" });
      expect(folder.changes.map((made) => Object.keys(made))).toEqual([
        [".halonic/hubs/default/hub.yaml", ".halonic/hubs/default/agents/clerk.agent.yaml"],
      ]);
      const loaded = await folder.load();
      expect(loaded.issues).toEqual([]);
      expect(filesOf(loaded, "agent").map((file) => [file.path, file.value.id])).toEqual([
        [".halonic/hubs/default/agents/clerk.agent.yaml", "clerk"],
      ]);
      expect((await host.list()).map((agent) => agent.id)).toEqual(["clerk"]);
      expect(host.hubs()).toEqual([{ id: "default", name: "Default" }]);
    });

    it("reads the hubs and taken ids from .halonic/ for the next agent", async () => {
      const folder = folderWith("code-folder");
      const host = new WorkspaceAgents(folder);
      await host.create({ name: "Clerk", hubId: "default" });

      const ref = await host.create({ name: "Clerk", hubId: "default" });

      expect(ref).toEqual({ hubId: "default", id: "clerk-2" });
      expect(Object.keys(folder.changes[1] ?? {})).toEqual([
        ".halonic/hubs/default/agents/clerk-2.agent.yaml",
      ]);
    });

    it("refuses a Default hub file there that doesn't load, naming it, and writes nothing", async () => {
      const folder = folderWith("code-folder", { ".halonic/hubs/default/hub.yaml": "id: [\n" });

      await expect(
        new WorkspaceAgents(folder).create({ name: "Clerk", hubId: "default" }),
      ).rejects.toMatchObject({ kind: "invalid_input", file: ".halonic/hubs/default/hub.yaml" });
      expect(folder.changes).toEqual([]);
    });

    it("writes a new workflow under .halonic/", async () => {
      const folder = folderWith("code-folder");

      await new WorkspaceWorkflows(folder).create({ name: "Daily summary", hubId: "default" });

      expect(folder.changes.map((made) => Object.keys(made))).toEqual([
        [
          ".halonic/hubs/default/hub.yaml",
          ".halonic/hubs/default/workflows/daily-summary.workflow.yaml",
        ],
      ]);
      expect(filesOf(await folder.load(), "workflow").map((file) => file.value.id)).toEqual([
        "daily-summary",
      ]);
    });

    it("writes a new routine under .halonic/", async () => {
      const folder = folderWith("code-folder", {
        ".halonic/hubs/acme/hub.yaml": "id: acme\nname: Acme\n",
        ".halonic/hubs/acme/agents/analyst.agent.yaml": acmeAgent,
      });
      const host = new WorkspaceRoutines({
        ...folder,
        timeZone: "Europe/Amsterdam",
        now: () => new Date("2026-12-01T08:00:00Z"),
      });

      await host.create({ name: "Weekly report", hubId: "acme", prompt: "Write the report." });

      expect(folder.changes.map((made) => Object.keys(made))).toEqual([
        [".halonic/hubs/acme/workflows/routines/weekly-report.routine.yaml"],
      ]);
      expect(filesOf(await folder.load(), "routine").map((file) => file.value.name)).toEqual([
        "Weekly report",
      ]);
    });

    it("writes a new skill and collection under .halonic/", async () => {
      const folder = folderWith("code-folder");

      await new WorkspaceNewSkill(folder).create({
        name: "Refunds",
        description: "Use for refund questions",
        hub: null,
      });
      await new WorkspaceNewCollection(folder).create({ name: "Claims" });

      expect(folder.changes.map((made) => Object.keys(made))).toEqual([
        [".halonic/library/skills/refunds/SKILL.md"],
        [".halonic/library/collections/claims.collection.yaml"],
      ]);
      const loaded = await folder.load();
      expect(filesOf(loaded, "skill").map((file) => file.value.name)).toEqual(["Refunds"]);
      expect(filesOf(loaded, "collection").map((file) => file.value.id)).toEqual(["claims"]);
    });
  });

  it("keeps a workspace project's places", async () => {
    const folder = folderWith("workspace-project");

    await new WorkspaceAgents(folder).create({ name: "Clerk", hubId: "default" });

    expect(folder.changes.map((made) => Object.keys(made))).toEqual([
      ["hubs/default/hub.yaml", "hubs/default/agents/clerk.agent.yaml"],
    ]);
    expect(filesOf(await folder.load(), "agent").map((file) => file.value.id)).toEqual(["clerk"]);
  });
});
