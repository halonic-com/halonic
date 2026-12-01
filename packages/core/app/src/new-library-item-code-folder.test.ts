import type { Digest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { filesOf, type LoadedWorkspace, loadWorkspace } from "@halonicjs/workspace";
import { expect, it } from "vitest";
import { itemPathIn, libraryItemPath, newLibraryFile } from "./new-library-item.ts";
import { TestDefinitionStore } from "./testing/memory-definition-store.ts";

/** SHA-256 from Web Crypto, as the platform's `Digest` adapter gives it. */
const digest: Digest = {
  async sha256(data) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)));
  },
};

/** An acme code folder: code at its root, no `workspace.yaml`, and the given files. */
function codeFolderWith(files: Record<string, string> = {}): Promise<LoadedWorkspace> {
  const folder = { "src/index.ts": "export {};\n", ...files };
  return loadWorkspace(new TestDefinitionStore(folder), { layout: "code-folder", digest });
}

const claims = "id: claims\nname: Claims\nfields:\n  name:\n    type: text\n";

verifies("app.new-library-item-code-folder", () => {
  it("puts a new collection under .halonic/, where loading the code folder finds it", async () => {
    const made = newLibraryFile(
      await codeFolderWith(),
      { kind: "collection", name: "Claims" },
      "code-folder",
    );
    if (!made.ok) throw new Error(made.error);

    expect(made.value.path).toBe(".halonic/library/collections/claims.collection.yaml");
    const reloaded = await codeFolderWith({ [made.value.path]: made.value.text });
    expect(reloaded.issues).toEqual([]);
    expect(filesOf(reloaded, "collection").map((file) => file.value.id)).toEqual(["claims"]);
  });

  it("numbers the id against the items in .halonic/", async () => {
    const workspace = await codeFolderWith({
      ".halonic/library/collections/claims.collection.yaml": claims,
    });

    const made = newLibraryFile(workspace, { kind: "collection", name: "Claims" }, "code-folder");

    expect(made.ok && made.value.path).toBe(
      ".halonic/library/collections/claims-2.collection.yaml",
    );
  });

  it("keeps a workspace project's paths at its root", () => {
    expect(libraryItemPath("skill", { hub: "acme", id: "refunds" })).toBe(
      "hubs/acme/library/skills/refunds/SKILL.md",
    );
    expect(libraryItemPath("skill", { hub: "acme", id: "refunds" }, "code-folder")).toBe(
      ".halonic/hubs/acme/library/skills/refunds/SKILL.md",
    );
    expect(itemPathIn("workspace-project", "hubs/default/hub.yaml")).toBe("hubs/default/hub.yaml");
    expect(itemPathIn("code-folder", "hubs/default/hub.yaml")).toBe(
      ".halonic/hubs/default/hub.yaml",
    );
  });
});
