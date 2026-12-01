import { EventBus, type WorkspaceScope } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { folderPathsOf, inCodeFolder } from "./code-folder-inside.ts";

/** The shell's file commands for the Acme folder: `fs_list` answers with `listed`. */
function acmeShell(listed: readonly string[]) {
  const calls: { command: string; args: Record<string, unknown> | undefined }[] = [];
  const shell = {
    invoke: async (command: string, args?: Record<string, unknown>) => {
      calls.push({ command, args });
      return listed;
    },
    openChannel: () => ({ argument: "__CHANNEL__:1", close: () => undefined }),
  };
  return { shell, calls };
}

verifies("studio.folder-facts", () => {
  describe("inCodeFolder", () => {
    it.each([
      ["src/index.ts", true],
      ["repo/README.md", true],
      ["Src/index.ts", true],
      ["hubs/support/hub.yaml", false],
      ["runtimes/node.runtime.yaml", false],
      // The workspace's Paperclip connections: the format's folder, though no registered kind's.
      ["connections/paperclip/acme.yaml", false],
      ["Connections/paperclip/acme.yaml", false],
      ["Node_Modules/left-pad/index.js", false],
      [".github/workflows/ci.yml", false],
      ["workspace.yaml", false],
    ] as const)("says %s is in a code folder: %s", (path, expected) => {
      expect(inCodeFolder(path)).toBe(expected);
    });
  });

  describe("folderPathsOf", () => {
    it("gives no paths without the shell's files, as in a browser", () => {
      expect(folderPathsOf(undefined, "/acme", new EventBus())).toBeUndefined();
    });

    it("lists without stepping into the kinds' folders or node_modules", async () => {
      const { shell, calls } = acmeShell(["workspace.yaml", "src/index.ts"]);
      const paths = folderPathsOf(shell, "/acme", new EventBus());
      await expect(paths?.list()).resolves.toEqual(["workspace.yaml", "src/index.ts"]);
      const leaveOut = calls.find((call) => call.command === "fs_list")?.args?.["leaveOut"];
      expect(leaveOut).toMatchObject({
        folders: expect.arrayContaining([
          "hubs",
          "library",
          "providers",
          "workflows",
          "connections",
        ]),
        names: ["node_modules"],
      });
      expect(leaveOut).not.toMatchObject({ folders: expect.arrayContaining(["integrations"]) });
    });

    it("says the paths may have changed when a file changes or is saved, until it stops", () => {
      const events: WorkspaceScope["events"] = new EventBus();
      const paths = folderPathsOf(acmeShell([]).shell, "/acme", events);
      let told = 0;
      const stop = paths?.subscribe(() => {
        told += 1;
      });
      events.emit("files.changed", { pending: {}, label: "New file" });
      events.emit("files.saved", { paths: ["src/index.ts"] });
      stop?.();
      events.emit("files.saved", { paths: ["src/index.ts"] });
      expect(told).toBe(2);
    });
  });
});
