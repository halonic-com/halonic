// A code folder keeps its items in `.halonic/`, laid out as a workspace
// project's root (requirement `workspace.code-folder-items`, HAL-22568). The
// loader reads it through a view that has `.halonic/` as its root, so the
// kinds' places, the reserved hub folders and the checks apply unchanged, and
// maps every path back to the folder afterwards.

import { OWN_DATA_FOLDERS, RESERVED_FOLDER } from "@halonicjs/format";
import type {
  DefinitionSource,
  Digest,
  LeaveOut,
  ListOptions,
  VersionOptions,
} from "@halonicjs/ports";
import { bytesToHex, canonicalJson, encodeUtf8 } from "@halonicjs/std";
import { missingWorkspaceFileCode } from "./checks/workspace-files.ts";
import type { LoadedWorkspace } from "./load-workspace.ts";
import { isUnreadable, readText, unreadableFileError } from "./unreadable.ts";

/**
 * How a folder holds its items: a workspace project has them at its root, a
 * code folder in its `.halonic/` folder.
 */
export type FolderLayout = "workspace-project" | "code-folder";

/**
 * Which layout a folder has: a workspace project when `workspace.yaml` is at
 * its root, a code folder otherwise. Every caller asks this one function, so
 * the Studio and the CLI never disagree.
 *
 * @throws KindedError `invalid_input` when `workspace.yaml` can't be read
 *
 * @example
 * const layout = await folderLayoutOf(source);
 * const workspace = await loadWorkspace(source, layout === "code-folder" ? { layout, digest } : {});
 */
export async function folderLayoutOf(source: DefinitionSource): Promise<FolderLayout> {
  const workspaceFile = await readText(source, "workspace.yaml");
  return workspaceFile === null ? "code-folder" : "workspace-project";
}

/**
 * A code folder's `.halonic/` as a source of its own: paths have no
 * `.halonic/` prefix, Halonic's own data there is left out, and nothing
 * outside `.halonic/` is listed, read or versioned, so editing the code
 * doesn't change the version.
 */
export class CodeFolderSource implements DefinitionSource {
  readonly location: string;
  readonly #folder: DefinitionSource;
  readonly #digest: Digest;

  /**
   * @param folder - the code folder, as its store reads it
   * @param digest - hashes the version; the core has no hash code of its own
   */
  constructor(folder: DefinitionSource, digest: Digest) {
    this.location = folder.location;
    this.#folder = folder;
    this.#digest = digest;
  }

  /** The files under `dir` in `.halonic/`, without the prefix and without Halonic's own data. */
  async list(dir?: string, options: ListOptions = {}): Promise<string[]> {
    const inFolder = dir === undefined ? RESERVED_FOLDER : inHalonic(dir);
    const paths = await this.#folder.list(inFolder, { leaveOut: inHalonicLeaveOut(options) });
    // The store may give the folder's name as it is on disk, such as `.Halonic`.
    return paths.map((path) => path.slice(path.indexOf("/") + 1));
  }

  /**
   * The file's text. A file the account may not read is named by its path
   * in the folder, with the `.halonic/` prefix, so the user finds it.
   *
   * @throws KindedError `invalid_input` when the file can't be read
   */
  async read(path: string): Promise<string | null> {
    try {
      return await this.#folder.read(inHalonic(path));
    } catch (error) {
      if (isUnreadable(error)) {
        throw unreadableFileError(inHalonic(path), error);
      }
      throw error;
    }
  }

  /**
   * `sha256:` and the first 16 hex characters of a hash over each listed
   * path and its text, as the folder stores give it. The folder store's own
   * version can't be asked: it would cover the code too.
   */
  async version(options: VersionOptions = {}): Promise<string> {
    const paths = await this.list(undefined, options);
    const texts = await Promise.all(paths.map((path) => this.read(path)));
    const listing = canonicalJson(paths.map((path, index) => [path, texts[index] ?? null]));
    const hash = bytesToHex(await this.#digest.sha256(encodeUtf8(listing)));
    return `sha256:${hash.slice(0, 16)}`;
  }
}

/**
 * The loaded `.halonic/` with every path given from the code folder's root.
 * A code folder's `.halonic/workspace.yaml` is optional, so its absence isn't
 * an issue there.
 */
export function inCodeFolder(loaded: LoadedWorkspace): LoadedWorkspace {
  return {
    ...loaded,
    files: loaded.files.map((file) => ({ ...file, path: inHalonic(file.path) })),
    issues: loaded.issues
      .filter((issue) => issue.code !== missingWorkspaceFileCode)
      .map((issue) => ({ ...issue, file: inHalonic(issue.file) })),
    ignored: loaded.ignored.map(inHalonic),
    leftOut: loaded.leftOut.map(inHalonic),
    ruleFiles: Object.fromEntries(
      Object.entries(loaded.ruleFiles).map(([path, text]) => [inHalonic(path), text]),
    ),
  };
}

function inHalonic(path: string): string {
  return `${RESERVED_FOLDER}/${path}`;
}

/** What to leave out in the folder: what the caller leaves out in `.halonic/`, and Halonic's own data. */
function inHalonicLeaveOut(options: ListOptions | VersionOptions): LeaveOut {
  const folders = [...(options.leaveOut?.folders ?? []), ...OWN_DATA_FOLDERS].map(inHalonic);
  return {
    folders,
    ...(options.leaveOut?.names === undefined ? {} : { names: options.leaveOut.names }),
  };
}
