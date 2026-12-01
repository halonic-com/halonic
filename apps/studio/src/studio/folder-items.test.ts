import { MemoryDefinitionStore } from "@halonicjs/adapter-memory";
import { createShell } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { desktopFeatures } from "./desktop-features.ts";
import { FolderFactsFromServices } from "./folder-facts.ts";
import { folderItemsFrom, loadOpenFolder } from "./folder-items.ts";

const clerkPath = ".halonic/agents/clerk.agent.yaml";
const clerk = "name: Clerk\ninstructions: Answer billing questions.\n";

/** A made-up code folder: Acme's billing service, with no items yet. */
function acmeCode(): MemoryDefinitionStore {
  return new MemoryDefinitionStore({
    "README.md": "Acme billing service.\n",
    "src/main.ts": "export const answer = 42;\n",
  });
}

/** The facts of `store`'s folder; `change` says a file changed, as the folder's events do. */
function factsOf(store: MemoryDefinitionStore) {
  const listeners = new Set<() => void>();
  const facts = new FolderFactsFromServices({
    changes: undefined,
    runs: undefined,
    inbox: undefined,
    paths: {
      list: () => store.list(),
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    items: folderItemsFrom(store),
  });
  facts.subscribe(() => undefined);
  const change = () => {
    for (const listener of listeners) listener();
  };
  return { facts, change };
}

function railNames(facts: FolderFactsFromServices): string[] {
  const shell = createShell({ ...desktopFeatures, host: "desktop-app", platform: "windows" });
  return shell.contributions.rail.shown(facts.facts).map((entry) => entry.label);
}

verifies("studio.folder-facts", () => {
  describe("kind and items", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("gives a folder without workspace.yaml as a code folder that gets items when an agent is written", async () => {
      const store = acmeCode();
      const folder = factsOf(store);
      await vi.waitFor(() => expect(folder.facts.facts.kind).toBe("code-folder"));
      expect(folder.facts.facts.hasItems).toBe(false);
      expect(railNames(folder.facts)).toEqual(["Home", "Code", "Changes", "Settings"]);

      await store.write(clerkPath, clerk);
      folder.change();
      await vi.waitFor(() => expect(folder.facts.facts.hasItems).toBe(true));
      expect(railNames(folder.facts)).toEqual([
        "Home",
        "Code",
        "Library",
        "Messenger",
        "Inbox",
        "Runs",
        "Changes",
        "Settings",
      ]);
    });

    it("doesn't count an item with an error until it is fixed", async () => {
      const store = acmeCode();
      await store.write(clerkPath, "name: [Clerk\n");
      expect(await folderItemsFrom(store).read()).toEqual({ kind: "code-folder", hasItems: false });
      await store.write(clerkPath, clerk);
      expect(await folderItemsFrom(store).read()).toEqual({ kind: "code-folder", hasItems: true });
    });

    it("gives a folder with workspace.yaml as a workspace project with items", async () => {
      const store = new MemoryDefinitionStore({ "workspace.yaml": "id: acme\nname: Acme\n" });
      expect(await folderItemsFrom(store).read()).toEqual({
        kind: "workspace-project",
        hasItems: true,
      });
    });
  });
});

describe("loadOpenFolder", () => {
  it("loads a code folder's items from .halonic/, named from the folder's root", async () => {
    const store = acmeCode();
    await store.write(clerkPath, clerk);
    const loaded = await loadOpenFolder(store);
    expect(loaded.files.map((file) => [file.path, file.kind])).toEqual([[clerkPath, "agent"]]);
  });
});
