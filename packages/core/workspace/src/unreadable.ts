import type { DefinitionSource } from "@halonicjs/ports";
import { KindedError } from "@halonicjs/std";

/**
 * The codes a store gives for a file the account may not read: `EACCES` on
 * Linux and macOS, `EPERM` on Windows. They are Node's, but the loader only
 * reads them off the error, so core uses no Node API.
 */
const unreadableCodes: ReadonlySet<unknown> = new Set(["EACCES", "EPERM"]);

/**
 * The user error for a workspace folder the account may not read, keeping
 * the store's error as its cause. Exported so that anything else that walks
 * the workspace, such as a run's copy with history off, says it as loading
 * does (`workspace.unreadable-folder`).
 *
 * @example
 * if (isUnreadableWorkspaceFolderError(error)) throw unreadableFolderError(error.path, error);
 */
export function unreadableFolderError(path: string, cause: unknown): KindedError {
  return new KindedError("invalid_input", `the workspace folder ${path} can't be read.`, {
    fix: "Check the folder's permissions, or move it out of the workspace.",
    cause,
  });
}

/**
 * The file's text, as {@link DefinitionSource.read} gives it. A file the
 * account may not read is the user's to fix, so it becomes an error that
 * names the file and says what to do, not a crash. Any other failure is
 * passed on as it is.
 *
 * @throws KindedError `invalid_input` when the file can't be read
 */
export async function readText(source: DefinitionSource, path: string): Promise<string | null> {
  try {
    return await source.read(path);
  } catch (error) {
    if (!isUnreadable(error)) {
      throw error;
    }
    throw unreadableFileError(path, error);
  }
}

/**
 * The user error for a workspace file the account may not read, keeping the
 * store's error as its cause. Exported for the same reason as
 * {@link unreadableFolderError} (`workspace.unreadable-file`).
 *
 * @example
 * if (isUnreadable(error)) throw unreadableFileError("notes/today.md", error);
 */
export function unreadableFileError(path: string, cause: unknown): KindedError {
  return new KindedError("invalid_input", `the workspace file ${path} can't be read.`, {
    fix: "Check the file's permissions, or move it out of the workspace.",
    cause,
  });
}

/** True for an error with one of the {@link unreadableCodes}. */
export function isUnreadable(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && unreadableCodes.has(Reflect.get(error, "code"))
  );
}
