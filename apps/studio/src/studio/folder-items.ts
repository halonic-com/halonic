import {
  TauriDefinitionStore,
  type TauriFileShell,
  webCryptoDigest,
} from "@halonicjs/adapter-fs-tauri";
import { itemPathIn } from "@halonicjs/app";
import { RESERVED_FOLDER } from "@halonicjs/format";
import type { DefinitionSource } from "@halonicjs/ports";
import type { FolderKind } from "@halonicjs/studio-shell";
import {
  type FolderLayout,
  folderLayoutOf,
  type LoadedWorkspace,
  loadWorkspace,
} from "@halonicjs/workspace";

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

/**
 * Loads the open folder with its layout (HAL-22568, decision 2): a folder with `workspace.yaml` at
 * its root as a workspace project, any other as a code folder, whose items are in `.halonic/`.
 * Paths stay given from the folder's root, so a code folder's are `.halonic/agents/…`.
 *
 * @throws KindedError `invalid_input` when the folder's files can't be read
 *
 * @example
 * const workspace = await loadOpenFolder(unsavedSource(files)); // a code folder's agents too
 */
export async function loadOpenFolder(source: DefinitionSource): Promise<LoadedWorkspace> {
  const once = readingSettingsOnce(source);
  const layout = await folderLayoutOf(once);
  return layout === "code-folder"
    ? await loadWorkspace(once, { layout, digest: webCryptoDigest })
    : await loadWorkspace(once);
}

/**
 * `source`, where `workspace.yaml` is read only once: asking for the layout and loading the
 * project then read it as one, so a load costs no more reads than before.
 */
function readingSettingsOnce(source: DefinitionSource): DefinitionSource {
  let settings: Promise<string | null> | undefined;
  return {
    location: source.location,
    list: (dir, options) => source.list(dir, options),
    read: (path) => {
      if (path !== "workspace.yaml") return source.read(path);
      settings ??= source.read(path);
      return settings;
    },
    version: (options) => source.version(options),
  };
}

/** The open folder's kind and whether it holds items, as the icon rail reads them. */
export interface FolderItemsAnswer {
  readonly kind: FolderKind;
  /** Always for a workspace project; for a code folder, while an item of a registered kind loads. */
  readonly hasItems: boolean;
}

/** Reads the open folder's kind and whether it holds items, each time it is asked. */
export interface FolderItems {
  /** @throws KindedError `invalid_input` when the folder's files can't be read */
  read(): Promise<FolderItemsAnswer>;
}

/**
 * The kind and items of a folder read through `source` (`studio.folder-facts`, HAL-22568
 * decisions 2 and 6). A file with an error didn't load, so it doesn't count; a fixed one does.
 *
 * @example
 * await folderItemsFrom(source).read(); // { kind: "code-folder", hasItems: false }
 */
export function folderItemsFrom(source: DefinitionSource): FolderItems {
  return {
    read: async () => {
      const layout = await folderLayoutOf(source);
      if (layout === "workspace-project") return { kind: layout, hasItems: true };
      const loaded = await loadWorkspace(source, { layout, digest: webCryptoDigest });
      return { kind: layout, hasItems: loaded.files.length > 0 };
    },
  };
}

/**
 * The open folder's kind and items, read from its saved files. Without the shell's files, as in a
 * browser, there are none, and the facts keep a workspace project with items.
 */
export function folderItemsOf(
  files: TauriFileShell | undefined,
  location: string,
): FolderItems | undefined {
  if (files === undefined) return undefined;
  return folderItemsFrom(new TauriDefinitionStore(files, location));
}

/**
 * The saved folder's layout, read once when Studio opens it, for the hosts that write new items
 * where the layout places them (`studio.new-in-code-folder`).
 *
 * @throws KindedError `invalid_input` when the folder's files can't be read
 */
export function folderLayoutAt(files: TauriFileShell, location: string): Promise<FolderLayout> {
  return folderLayoutOf(new TauriDefinitionStore(files, location));
}
