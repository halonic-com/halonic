// Which files of a deployed snapshot a cloud run copies into its container's `/work`
// (requirement `cloudflare-storage.work-files`): the files in the agent's working folder,
// never a credential file, a dot folder or a path that clashes with another by case, within
// fixed caps. One rule, so the deploy that refuses a snapshot and the run that copies it
// can't disagree.

import { isCredentialFile } from "@halonicjs/app";
import { isInWorkingFolder, workingFolderProblem } from "@halonicjs/format";

/** The caps of a run's `/work` copy, in bytes and files. Fixed: no setting raises them. */
export const workFileLimits = {
  /** The most one file may hold: the session writer's own read limit. */
  fileBytes: 1_048_576,
  /** The most all files together may hold. */
  totalBytes: 10_485_760,
  /** The most files a copy may hold. */
  files: 2_000,
} as const;

/** A file of the snapshot, by its path in the workspace, and its size in bytes. */
export interface SnapshotFileSize {
  readonly path: string;
  readonly bytes: number;
}

/** A file the copy takes: its path in the workspace and its path inside `/work`. */
export interface WorkFile {
  readonly path: string;
  readonly name: string;
}

/** What a working folder gives: the files the copy takes, and the paths it leaves out. */
export interface WorkFilesChoice {
  readonly files: readonly WorkFile[];
  readonly leftOut: readonly string[];
}

/**
 * The files of `paths` the copy takes from `workingFolder`, each with its name inside `/work`,
 * and the paths in the folder it leaves out: a credential file (`isCredentialFile`), any path
 * with a part that starts with `.` or isn't a plain name, and a path that clashes with an
 * earlier one when letter case is ignored. A path is in the folder only when it starts with it
 * exactly and `isInWorkingFolder` agrees.
 *
 * @throws Error when `workingFolder` isn't one an agent may have, such as one in `hubs/`
 *
 * @example
 * chooseWorkFiles(["files/agents/writer/notes.md"], "files/agents/writer");
 * // { files: [{ path: "files/agents/writer/notes.md", name: "notes.md" }], leftOut: [] }
 */
export function chooseWorkFiles(paths: readonly string[], workingFolder: string): WorkFilesChoice {
  const problem = workingFolderProblem(workingFolder);
  if (problem !== null) throw new Error(`The working folder can't be copied: ${problem}.`);
  const prefix = `${workingFolder}/`;
  const files: WorkFile[] = [];
  const leftOut: string[] = [];
  const taken = new Set<string>();
  // By code unit, so the first of two clashing paths is the same on every machine.
  const sorted = [...paths].sort((left, right) => (left < right ? -1 : 1));
  for (const path of sorted) {
    if (!path.startsWith(prefix) || !isInWorkingFolder(path, workingFolder)) continue;
    const name = path.slice(prefix.length);
    const folded = name.toLowerCase();
    if (!plainName(name) || isCredentialFile(name) || taken.has(folded)) {
      leftOut.push(path);
      continue;
    }
    taken.add(folded);
    files.push({ path, name });
  }
  return { files, leftOut };
}

/** Whether every part of `name` is a plain file or folder name: not empty, `.` or `..`, no leading `.`, no control character. */
function plainName(name: string): boolean {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: a control character is what it refuses.
  if (/[\u0000-\u001f\u007f\\]/u.test(name)) return false;
  return name.split("/").every((part) => part !== "" && !part.startsWith("."));
}

/** How a copy is over its caps: counts and bytes, which say nothing of what the files are. */
export interface WorkFilesOverCap {
  readonly files: number;
  readonly totalBytes: number;
  /** How many files are over {@link workFileLimits}`.fileBytes`. */
  readonly filesOverFileCap: number;
}

/**
 * How `sizes` is over {@link workFileLimits}, or `null` when it fits.
 *
 * @example
 * workFilesOverCap([{ path: "a.md", bytes: 2_000_000 }]); // { files: 1, totalBytes: 2000000, filesOverFileCap: 1 }
 */
export function workFilesOverCap(sizes: readonly SnapshotFileSize[]): WorkFilesOverCap | null {
  const totalBytes = sizes.reduce((sum, file) => sum + file.bytes, 0);
  const filesOverFileCap = sizes.filter((file) => file.bytes > workFileLimits.fileBytes).length;
  const fits =
    sizes.length <= workFileLimits.files &&
    totalBytes <= workFileLimits.totalBytes &&
    filesOverFileCap === 0;
  return fits ? null : { files: sizes.length, totalBytes, filesOverFileCap };
}

/**
 * The message of a copy over its caps: counts and bytes only, so it can reach a user of a
 * scoped deployment without naming a file.
 */
export function overCapMessage(over: WorkFilesOverCap): string {
  return (
    `The agent's working folder is over the cloud copy's caps: ${over.files} files ` +
    `(at most ${workFileLimits.files}), ${over.totalBytes} bytes (at most ${workFileLimits.totalBytes}), ` +
    `${over.filesOverFileCap} files over ${workFileLimits.fileBytes} bytes each.`
  );
}
