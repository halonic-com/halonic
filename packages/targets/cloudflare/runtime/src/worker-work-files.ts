// The files a cloud run starts with in its container's `/work` (requirement
// `runtime.worker-work-files`): the agent's working folder from the snapshot this Worker
// version serves, chosen by `chooseWorkFiles`, read whole and checked against the caps before
// anything is written, then written once per container. Errors give counts only: in a scoped
// deployment they reach the run's user, and a file's name can say what the folder holds.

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

/** The working folder of a harness agent, as its kept file names it or by default. */
export function workingFolderOf(agent: Pick<HarnessAgent, "agentId" | "file">): string {
  return agent.file.workingFolder ?? defaultWorkingFolder(agent.agentId);
}

/**
 * The files of `workingFolder` in the snapshot, read whole and within the caps.
 *
 * @param source - the Worker's pinned definitions, which check each file against the manifest
 * @throws Error, naming no file, when the copy is over its caps (counted up to the file that
 *   tipped it over), when a file doesn't match the snapshot or can't be read, or when the
 *   folder isn't one an agent may have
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
  for (const [index, file] of files.entries()) {
    const text = await readOne(source, file.path);
    sizes[index] = { path: file.path, bytes: encoder.encode(text).byteLength };
    const over = workFilesOverCap(sizes);
    if (over !== null) throw new Error(overCapMessage(over));
    texts.push({ name: file.name, text });
  }
  return texts;
}

/** One file's text, or an error that doesn't name it. */
async function readOne(source: Pick<DefinitionSource, "read">, path: string): Promise<string> {
  let text: string | null;
  try {
    text = await source.read(path);
  } catch {
    // The source's error names the path; the run's user must not see it. Deploying again fixes both causes.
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
 * Writes `files` into the container's `/work`, unless it already holds anything: the copy runs
 * once per container, before its first step, so a later step or a second agent of the run
 * finds `/work` as the earlier one left it.
 *
 * @example
 * await copyWorkFiles(session, await readWorkFiles(definitions, "files/agents/writer"));
 */
export async function copyWorkFiles(
  session: SandboxSession,
  files: readonly WorkFileText[],
): Promise<void> {
  if (files.length === 0) return;
  const writer = sessionSettingsFolder(workFolderSession(session));
  if ((await writer.list(containerFolders.working)).length > 0) return;
  for (let start = 0; start < files.length; start += writesAtOnce) {
    const batch = files.slice(start, start + writesAtOnce);
    await Promise.all(
      batch.map((file) =>
        writer.write(posixPath.join(containerFolders.working, file.name), file.text),
      ),
    );
  }
}
