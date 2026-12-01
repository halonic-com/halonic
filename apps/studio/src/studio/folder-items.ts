import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import { itemPathIn } from "@halonicjs/app";
import { RESERVED_FOLDER } from "@halonicjs/format";
import type { DefinitionSource } from "@halonicjs/ports";
import { type FolderLayout, type LoadedWorkspace, loadWorkspace } from "@halonicjs/workspace";

/** What the item hosts read of the open folder's files, with unsaved changes applied. */
export interface FolderItemFiles {
  read(path: string): Promise<string | null>;
  list(dir: string): Promise<string[]>;
}

/**
 * Loads the open folder's items for a host, as its layout has them (`studio.new-in-code-folder`).
 * `sourceOf` is the host's own source, over files laid out as a workspace project's root; in a code
 * folder it is given the folder's `.halonic/` as that root, so the host's list of places stays the
 * same. Every path the load returns is from the open folder's root, with `.halonic/` in a code
 * folder, so an item is written, opened and watched where it really is.
 *
 * @example
 * const workspace = await loadFolderItems(files, "code-folder", unsavedWorkspaceSource);
 * workspace.files[0]?.path; // ".halonic/hubs/default/agents/clerk.agent.yaml"
 */
export function loadFolderItems(
  files: FolderItemFiles,
  layout: FolderLayout,
  sourceOf: (files: FolderItemFiles) => DefinitionSource,
): Promise<LoadedWorkspace> {
  if (layout === "workspace-project") return loadWorkspace(sourceOf(files));
  const items = sourceOf(insideHalonic(files));
  const source: DefinitionSource = {
    location: items.location,
    // The loader asks for `.halonic/` alone, and leaves Halonic's own data out of what it gets.
    list: async () => (await items.list()).map((path) => itemPathIn(layout, path)),
    read: (path) => files.read(path),
    version: () => items.version(),
  };
  return loadWorkspace(source, { layout, digest: webCryptoDigest });
}

/** The folder's `.halonic/` as files of their own, with paths inside it. */
function insideHalonic(files: FolderItemFiles): FolderItemFiles {
  const prefix = `${RESERVED_FOLDER}/`;
  return {
    read: (path) => files.read(`${prefix}${path}`),
    list: async (dir) =>
      (await files.list(`${prefix}${dir}`)).map((path) => path.slice(prefix.length)),
  };
}
