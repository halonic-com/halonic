// The files a cloud run starts with in its container's `/work` (requirement
// `runtime.worker-work-files`): the agent's working folder from the snapshot this Worker
// version serves, chosen by `chooseWorkFiles`, read whole and checked against the caps before
// anything is written, then written once per container, ending with a marker. Errors give
// counts only: in a scoped deployment they reach the run's user, and a file's name can say what
// the folder holds.

import {
  chooseWorkFiles,
  overCapMessage,
  type SnapshotFileSize,
  workFilesOverCap,
} from "@halonicjs/adapter-cloudflare-storage";
import { sessionSettingsFolder } from "@halonicjs/adapter-harness-kit/web";
import type { HarnessAgent } from "@halonicjs/engine";
import { defaultWorkingFolder } from "@halonicjs/format";
import type { DefinitionSource, SandboxSession } from "@halonicjs/ports";
import { posixPath } from "@halonicjs/std";
import { containerFolders } from "./container-profiles.ts";

/** One file of the copy: its name inside `/work`, and its text. */
export interface WorkFileText {
  readonly name: string;
  readonly text: string;
}

/** How many files are written at once: each is one `sh` started in the container. */
const writesAtOnce = 8;

/** How many files are read from the snapshot at once: each is one R2 read. */
const readsAtOnce = 8;

/** The working folder of a harness agent, as its kept file names it or by default. */
export function workingFolderOf(agent: Pick<HarnessAgent, "agentId" | "file">): string {
  return agent.file.workingFolder ?? defaultWorkingFolder(agent.agentId);
}

/**
 * The files of `workingFolder` in the snapshot, read whole and within the caps.
 *
 * @param source - the Worker's pinned definitions, which check each file against the manifest
 * @throws Error, naming no file, when the copy is over its caps (counted up to the batch of
 *   reads that tipped it over), when a file doesn't match the snapshot or can't be read, or
 *   when the folder isn't one an agent may have
 */
export async function readWorkFiles(
  source: Pick<DefinitionSource, "list" | "read">,
  workingFolder: string,
): Promise<WorkFileText[]> {
  const { files } = chooseWorkFiles(await source.list(), workingFolder);
  const sizes: SnapshotFileSize[] = files.map((file) => ({ path: file.path, bytes: 0 }));
  const tooMany = workFilesOverCap(sizes);
  if (tooMany !== null) throw new Error(overCapMessage(tooMany));
  const texts: WorkFileText[] = [];
  const encoder = new TextEncoder();
  for (let start = 0; start < files.length; start += readsAtOnce) {
    const batch = files.slice(start, start + readsAtOnce);
    const read = await Promise.all(batch.map((file) => readOne(source, file.path)));
    for (const [offset, text] of read.entries()) {
      const file = batch[offset];
      if (file === undefined) continue;
      sizes[start + offset] = { path: file.path, bytes: encoder.encode(text).byteLength };
      texts.push({ name: file.name, text });
    }
    const over = workFilesOverCap(sizes);
    if (over !== null) throw new Error(overCapMessage(over));
  }
  return texts;
}

/** One file's text, or an error that doesn't name it. */
async function readOne(source: Pick<DefinitionSource, "read">, path: string): Promise<string> {
  let text: string | null;
  try {
    text = await source.read(path);
  } catch (error) {
    // The source's error names the path: the deployer finds it in the Worker's log, while the
    // run's user must not see it. Deploying again fixes both causes.
    console.error("halonic: a file of an agent's working folder can't be copied:", error);
    throw new Error(
      "A file of the agent's working folder doesn't match the deployed snapshot or can't be read. Deploy again.",
    );
  }
  if (text === null) {
    throw new Error("A file of the agent's working folder is missing from the deployed snapshot.");
  }
  return text;
}

/**
 * `session` as the settings writer sees it when its one folder is `/work`: the writer then
 * reaches nothing else, refuses a path under a symlinked folder and writes each file through a
 * temporary file and a rename, so a link at a file's place is replaced, never followed.
 */
function workFolderSession(session: SandboxSession): SandboxSession {
  return {
    profile: { ...session.profile, settingsFolder: null, tempFolder: containerFolders.working },
    get fence() {
      return session.fence;
    },
    start: (command) => session.start(command),
    onBlocked: (listener) => session.onBlocked(listener),
    close: () => session.close(),
  };
}

/**
 * The file a finished copy leaves, outside `/work` so the agent's own files never clash with it.
 * It's written after every file of the copy, so a copy that stopped partway has none. It sits in
 * the program's temp folder, which the agent may clean: once it's gone, the next step copies the
 * snapshot over `/work` again, replacing the files it names and bringing back deleted ones.
 */
export const workCopiedMarker = posixPath.join(containerFolders.temp, "halonic-work-copied");

/**
 * Whether this container's `/work` copy has finished. The copy runs only until it has, once per
 * container before its first step, so a later step or a second agent of the run finds `/work`
 * as the earlier one left it, and doesn't read the folder from the snapshot again. A copy that
 * stopped partway runs again whole.
 *
 * @example
 * const work = (await workCopyDone(session)) ? [] : await readWorkFiles(definitions, folder);
 */
export async function workCopyDone(session: SandboxSession): Promise<boolean> {
  return await sessionSettingsFolder(session).exists(workCopiedMarker);
}

/**
 * Writes `files` into the container's `/work`, then {@link workCopiedMarker}. Call it only when
 * {@link workCopyDone} says the copy hasn't finished.
 *
 * @example
 * await copyWorkFiles(session, await readWorkFiles(definitions, "files/agents/writer"));
 */
export async function copyWorkFiles(
  session: SandboxSession,
  files: readonly WorkFileText[],
): Promise<void> {
  const writer = sessionSettingsFolder(workFolderSession(session));
  for (let start = 0; start < files.length; start += writesAtOnce) {
    const batch = files.slice(start, start + writesAtOnce);
    await Promise.all(
      batch.map((file) =>
        writer.write(posixPath.join(containerFolders.working, file.name), file.text),
      ),
    );
  }
  await sessionSettingsFolder(session).write(workCopiedMarker, "");
}
