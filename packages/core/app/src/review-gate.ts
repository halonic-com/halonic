// Which files the assistant may write (HAL-65 section F, rules A and B,
// HAL-3947). The review service asks before it touches the store, so a path
// it refuses is never read or written, whatever store sits behind it. A code
// folder's `.halonic/` holds its items (HAL-22568, decision 7), so there the
// gate opens for a kind's place in it and for nothing else in it.

import { OWN_DATA_FOLDERS, RESERVED_FOLDER } from "@halonicjs/format";
import { checkWorkspacePath, isPrivateWorkspacePath, segmentAsOpened } from "@halonicjs/ports";
import { type FolderLayout, placeOf } from "@halonicjs/workspace";

/**
 * Why the assistant may not write a file:
 * - `not-allowed`: never, in any mode: an unsafe path, a private one, one
 *   inside `.git/` or Halonic's own `.halonic/` (rule A), or a common
 *   credential file; in a code folder, also a file in its `.halonic/` that
 *   no kind places there;
 * - `untrusted`: not while the workspace is untrusted, because it isn't a
 *   Halonic item file (rule B).
 *
 * The `propose_file` and `propose_delete` tools turn these into the words
 * the model reads.
 */
export type ProposalRefusal = "not-allowed" | "untrusted";

/** Folder names the assistant never writes into, as the port's private rule compares names. */
const forbiddenFolders: ReadonlySet<string> = new Set([".git", RESERVED_FOLDER]);

/** Halonic's own data in a code folder's `.halonic/`, as {@link segmentAsOpened} gives the names. */
const ownDataFolders: ReadonlySet<string> = new Set(OWN_DATA_FOLDERS.map(segmentAsOpened));

/**
 * Whether a path is one the assistant may never write (rule A): unsafe
 * (absolute, `..`, `.` or empty segments, a backslash or NUL), private as
 * the `DefinitionStore` port defines it (`.env*`, `.envrc`, NTFS streams,
 * 8.3 short names such as `GIT~1`), or with any segment that opens as
 * `.git` or `.halonic` on Windows or macOS (`.Halonic./x`, `hubs/h/.HALONIC/x`).
 *
 * In a code folder the root `.halonic/` holds the items, so a path in it,
 * spelled exactly `.halonic/`, is judged by what follows: never Halonic's
 * own data ({@link OWN_DATA_FOLDERS}, such as `.halonic/review/`), and never
 * a `.git` or `.halonic` folder further in, such as a hub's own `.halonic/`.
 * Any other spelling that opens as `.halonic` is still refused there, so the
 * gate and the loader always mean the same folder. Run proposals don't pass
 * a layout: they still never write in `.halonic/`.
 *
 * @param layout - where the folder keeps its items; a workspace project by default
 *
 * @example
 * isNeverWritten(".Halonic./review/x.json"); // true
 * isNeverWritten("agents/clerk.agent.yaml"); // false
 * isNeverWritten(".halonic/agents/clerk.agent.yaml", "code-folder"); // false
 * isNeverWritten(".halonic/review/x.json", "code-folder"); // true
 */
export function isNeverWritten(path: string, layout: FolderLayout = "workspace-project"): boolean {
  try {
    checkWorkspacePath(path);
  } catch {
    return true;
  }
  if (isPrivateWorkspacePath(path)) {
    return true;
  }
  const inItems = layout === "code-folder" ? pathInItemsFolder(path) : undefined;
  if (inItems === undefined) {
    return hasForbiddenFolder(path.split("/"));
  }
  const [first = ""] = inItems;
  return ownDataFolders.has(segmentAsOpened(first)) || hasForbiddenFolder(inItems);
}

function hasForbiddenFolder(segments: readonly string[]): boolean {
  return segments.some((segment) => forbiddenFolders.has(segmentAsOpened(segment)));
}

/**
 * The segments after a code folder's `.halonic/`, or `undefined` when the
 * path doesn't start with `.halonic` spelled exactly so. `.halonic` alone,
 * the folder itself, gives no segments.
 */
function pathInItemsFolder(path: string): string[] | undefined {
  const [first, ...rest] = path.split("/");
  return first === RESERVED_FOLDER ? rest : undefined;
}

/** File names that commonly hold a credential, as {@link segmentAsOpened} gives them. */
const credentialNames: ReadonlySet<string> = new Set([
  ".npmrc",
  ".yarnrc.yml",
  ".netrc",
  "_netrc",
  ".pypirc",
  ".git-credentials",
  ".pgpass",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
  "id_ecdsa_sk",
  "id_ed25519_sk",
]);

/** File name endings of keys and certificates with their private key. */
const credentialEndings: readonly string[] = [".pem", ".key", ".p12", ".pfx"];

/** Folders whose every file may hold a credential. */
const credentialFolders: ReadonlySet<string> = new Set([".ssh", ".gnupg"]);

/** A folder and the file in it that holds a credential. */
const credentialFilesIn: ReadonlyMap<string, string> = new Map([
  [".aws", "credentials"],
  [".docker", "config.json"],
  [".kube", "config"],
]);

/**
 * Whether a path is a common credential file the assistant never reads or
 * writes (`assistant.build.no-credential-files`), even in a trusted
 * workspace, so a planted item can't get the model to send one to its
 * provider: `.npmrc`, `.netrc`, `.pypirc`, `.git-credentials`, an SSH key
 * such as `id_ed25519`, a `*.pem` or `*.key`, `.aws/credentials`, or
 * anything in `.ssh/`. Each segment is compared the way Windows and macOS
 * open it, so `.NPMRC.` counts as `.npmrc`. A path that is only a folder
 * counts too when it is `.ssh` or `.gnupg`.
 *
 * @example
 * isCredentialFile("hubs/h/.Npmrc"); // true
 * isCredentialFile("keys/id_ed25519.pub"); // false
 */
export function isCredentialFile(path: string): boolean {
  const segments = path.split("/").map(segmentAsOpened);
  const name = segments.at(-1) ?? "";
  const folder = segments.at(-2);
  return (
    credentialNames.has(name) ||
    credentialEndings.some((ending) => name.endsWith(ending)) ||
    segments.some((segment) => credentialFolders.has(segment)) ||
    (folder !== undefined && credentialFilesIn.get(folder) === name)
  );
}

/**
 * Why the assistant may not write `path` now, or `null` when it may.
 * While the workspace is untrusted, only a file that `placeOf` gives a kind
 * for may be written: an agent, a workflow, `models.yaml` and the like.
 * Any other path is `untrusted` then, `.envrc` and `.git/` included, so
 * the model reads the one answer the requirement gives while untrusted.
 * Rule A still refuses an item path that is never written, such as
 * `hubs/GIT~1/agents/a.agent.yaml`, in every mode, and so does the
 * credential rule ({@link isCredentialFile}).
 *
 * In a code folder the items are in `.halonic/`: there only a file that
 * `placeOf` gives a kind for, read from inside `.halonic/`, may be written,
 * such as `.halonic/agents/clerk.agent.yaml`, trusted or not; any other file
 * in it is not allowed. While untrusted, a file outside `.halonic/` is code,
 * not an item, so it is `untrusted` even where a project would hold an item.
 *
 * @param trusted - whether the workspace is trusted, read for this call
 * @param layout - where the folder keeps its items; a workspace project by default
 */
export function proposalRefusal(
  path: string,
  trusted: boolean,
  layout: FolderLayout = "workspace-project",
): ProposalRefusal | null {
  const itemPath = layout === "code-folder" ? pathInItemsFolder(path)?.join("/") : path;
  const isItem = itemPath !== undefined && placeOf(itemPath) !== undefined;
  if (!trusted && !isItem) {
    return "untrusted";
  }
  return isNotAllowed(path, layout) ? "not-allowed" : null;
}

/**
 * Whether the assistant may never write the file at `path`, in any mode:
 * a path {@link isNeverWritten} refuses, a credential file
 * ({@link isCredentialFile}), or, in a code folder, a file in its
 * `.halonic/` that no kind places there, `.halonic` itself included. The
 * one check that `propose_file`, Undo and Redo, and the review records
 * share, so a step or a record can't bring back what a proposal may not
 * write. A folder to list is judged by {@link isNeverWritten} alone: a
 * folder is never an item.
 *
 * @param layout - where the folder keeps its items; a workspace project by default
 *
 * @example
 * isNotAllowed(".halonic/notes.txt", "code-folder"); // true
 * isNotAllowed(".halonic/agents/clerk.agent.yaml", "code-folder"); // false
 */
export function isNotAllowed(path: string, layout: FolderLayout = "workspace-project"): boolean {
  if (isNeverWritten(path, layout) || isCredentialFile(path)) {
    return true;
  }
  const inItems = layout === "code-folder" ? pathInItemsFolder(path) : undefined;
  return inItems !== undefined && placeOf(inItems.join("/")) === undefined;
}

/** What {@link storeRefusing} gives when the store refused the path. */
export const refused = Symbol("refused");

/**
 * Runs one store call, giving {@link refused} for the `RangeError` the
 * `DefinitionStore` port throws for a path it won't serve, such as one
 * through a symlink or a junction: the real-path check the assistant's
 * writes and a run proposal's Accept share. Any other error is thrown.
 */
export async function storeRefusing<T>(call: () => Promise<T>): Promise<T | typeof refused> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof RangeError) {
      return refused;
    }
    throw error;
  }
}
