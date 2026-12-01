import type { TauriFileShell } from "@halonicjs/adapter-fs-tauri";
import { reviewServiceKey } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import type { FolderLayout } from "@halonicjs/workspace";
import { describe, expect, it } from "vitest";
import { openFolderScope } from "./open-folder-scope.ts";
import type { WorkspaceTrust } from "./workspace-trust.ts";

const location = "/folders/acme-shop";
const agentPath = ".halonic/agents/clerk.agent.yaml";

/** A shell that names every path it was asked about and answers none, so a write goes no further. */
function silentShell() {
  const paths: string[] = [];
  const shell: TauriFileShell = {
    invoke: async (_command, args) => {
      if (typeof args?.["path"] === "string") paths.push(args["path"]);
      throw new Error("This test's shell answers nothing.");
    },
    openChannel: () => ({ argument: "__CHANNEL__:0", close: () => {} }),
  };
  return { shell, paths };
}

const trusted = {
  isTrusted: () => true,
  refresh: async () => {},
  followAssistantAdded: () => {},
} as unknown as WorkspaceTrust;

/** Asks the scope's review gate to write the agent, and lists the paths that reached the files. */
async function proposeAgent(layout: FolderLayout) {
  const { shell, paths } = silentShell();
  const review = openFolderScope(shell, location, trusted, layout).services.get(reviewServiceKey);
  const card = { chatId: "c1", cardId: "k1" };
  const outcome = await review
    .propose({ path: agentPath, content: "name: Clerk\n", expected: "absent", card })
    .catch(() => "reached the files");
  return { outcome, paths };
}

verifies("app.assistant-no-git-or-halonic", () => {
  describe("openFolderScope", () => {
    it("lets the review gate write a kind's place in a code folder's .halonic/", async () => {
      const { outcome, paths } = await proposeAgent("code-folder");
      expect(outcome).toBe("reached the files");
      expect(paths).toContain(agentPath);
    });

    it("keeps refusing .halonic/ in a workspace project, before it touches a file", async () => {
      const { outcome, paths } = await proposeAgent("workspace-project");
      expect(outcome).toEqual({ status: "refused", reason: "not-allowed" });
      expect(paths).toEqual([]);
    });
  });
});
