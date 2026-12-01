import type { Digest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { folderLayoutOf, loadWorkspace, misplacedFileCode } from "./index.ts";
import { LeftOutSource } from "./test/left-out-source.ts";

/** SHA-256 from Web Crypto, as the platform's `Digest` adapter gives it. */
const digest: Digest = {
  async sha256(data) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)));
  },
};

const clerk = "name: Clerk\ninstructions: Answer billing questions.\n";

/** A made-up code folder: Acme's billing service, with one agent in `.halonic/`. */
function acmeCode(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "README.md": "Acme billing service.\n",
    "src/main.ts": "export const answer = 42;\n",
    ".halonic/agents/clerk.agent.yaml": clerk,
    ".halonic/review/x.json": "{}\n",
    ".halonic/proposals/y.json": "{}\n",
    ".halonic/briefs/b.md": "A brief.\n",
    ".halonic/staging/s/hub.yaml": "name: Staged\n",
    ...extra,
  };
}

function loadCode(source: LeftOutSource) {
  return loadWorkspace(source, { layout: "code-folder", digest });
}

verifies("workspace.code-folder-items", () => {
  describe("loading a code folder", () => {
    it("loads an agent in .halonic/agents at its path in the folder", async () => {
      const workspace = await loadCode(new LeftOutSource(acmeCode()));

      expect(workspace.files.map((file) => [file.path, file.kind, file.hub])).toEqual([
        [".halonic/agents/clerk.agent.yaml", "agent", null],
      ]);
      expect(workspace.issues).toEqual([]);
    });

    it("skips Halonic's own data in .halonic/ without reading it or a warning", async () => {
      const source = new LeftOutSource(acmeCode());

      const workspace = await loadCode(source);

      expect(workspace.ignored).toEqual([]);
      expect(workspace.issues).toEqual([]);
      const touched = [...source.listed, ...source.reads];
      expect(touched.filter((path) => !path.startsWith(".halonic/agents/"))).toEqual([]);
    });

    it("never lists or reads the code, and its version ignores it", async () => {
      const source = new LeftOutSource(acmeCode());

      const before = await loadCode(source);
      const after = await loadCode(
        new LeftOutSource(acmeCode({ "src/main.ts": "export const answer = 43;\n" })),
      );

      const touched = [...source.listed, ...source.reads];
      expect(touched.filter((path) => !path.startsWith(".halonic/"))).toEqual([]);
      expect(after.version).toBe(before.version);
    });

    it("changes its version when an item changes", async () => {
      const before = await loadCode(new LeftOutSource(acmeCode()));
      const after = await loadCode(
        new LeftOutSource(acmeCode({ ".halonic/agents/clerk.agent.yaml": `${clerk}# edited\n` })),
      );

      expect(after.version).not.toBe(before.version);
    });

    it("warns about a misplaced file in .halonic/ and names it from the folder's root", async () => {
      const workspace = await loadCode(
        new LeftOutSource(acmeCode({ ".halonic/agents/clerk.yaml": clerk })),
      );

      expect(workspace.ignored).toEqual([".halonic/agents/clerk.yaml"]);
      expect(workspace.issues.map((issue) => [issue.file, issue.code])).toEqual([
        [".halonic/agents/clerk.yaml", misplacedFileCode],
      ]);
    });

    it("keeps a hub's own .halonic/ reserved and loads the hub's items", async () => {
      const workspace = await loadCode(
        new LeftOutSource(
          acmeCode({
            ".halonic/hubs/billing/hub.yaml": "name: Billing\n",
            ".halonic/hubs/billing/.halonic/source.json": "{}\n",
          }),
        ),
      );

      expect(workspace.files.map((file) => file.path)).toContain(".halonic/hubs/billing/hub.yaml");
      expect(workspace.ignored).toEqual([]);
    });

    it("names a file with an error from the folder's root", async () => {
      const workspace = await loadCode(
        new LeftOutSource(acmeCode({ ".halonic/agents/broken.agent.yaml": "name: [\n" })),
      );

      expect(workspace.issues.map((issue) => issue.file)).toEqual([
        ".halonic/agents/broken.agent.yaml",
      ]);
    });
  });

  describe("loading a code folder with an item the account may not read", () => {
    it("names the file from the folder's root", async () => {
      const source = new LeftOutSource(acmeCode());
      source.read = async (path) => {
        throw Object.assign(new Error(`EACCES: ${path}`), { code: "EACCES" });
      };

      await expect(loadCode(source)).rejects.toThrow(
        "the workspace file .halonic/agents/clerk.agent.yaml can't be read.",
      );
    });
  });

  describe("loading a workspace project", () => {
    it("still never reads its root .halonic/", async () => {
      const source = new LeftOutSource({
        "workspace.yaml": "id: acme\nname: Acme\n",
        ".halonic/agents/clerk.agent.yaml": clerk,
      });

      const workspace = await loadWorkspace(source);

      expect(source.reads.filter((path) => path.startsWith(".halonic/"))).toEqual([]);
      expect(workspace.files.map((file) => file.path)).toEqual(["workspace.yaml"]);
      expect(workspace.ignored).toEqual([]);
    });
  });

  describe("folderLayoutOf", () => {
    it("is a workspace project with workspace.yaml at the root, else a code folder", async () => {
      const project = new LeftOutSource({ "workspace.yaml": "id: acme\nname: Acme\n" });

      expect(await folderLayoutOf(project)).toBe("workspace-project");
      expect(await folderLayoutOf(new LeftOutSource(acmeCode()))).toBe("code-folder");
    });
  });
});
