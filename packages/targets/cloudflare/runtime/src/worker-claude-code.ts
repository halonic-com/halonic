// Claude Code in a run's container (requirement `runtime.worker-executor`). The Worker has no
// disk, so the program's settings and the run's instruction files are written inside the
// container, through the session, before the program starts. The container's working folder
// starts with the agent's working folder from the snapshot (`runtime.worker-work-files`).

import { claudeCodeWebHarness } from "@halonicjs/adapter-harness-claude-code/web";
import {
  type SettingsFolderWriter,
  sessionSettingsFolder,
} from "@halonicjs/adapter-harness-kit/web";
import type { HarnessAgent, HarnessInstructionSource } from "@halonicjs/engine";
import type { Harness, HarnessTask, ProgramProbe } from "@halonicjs/ports";
import { posixPath } from "@halonicjs/std";
import type {
  WorkerInstructionFile,
  WorkerInstructions,
  WorkerOpenInstructions,
} from "./worker-instructions.ts";
import {
  copyWorkFiles,
  type WorkFileText,
  workCopyDone,
  workingFolderOf,
} from "./worker-work-files.ts";

/** The key of an agent's instruction files: its run and its id. */
function filesKey(runId: string, agentId: string): string {
  return JSON.stringify([runId, agentId]);
}

/**
 * The Worker's instructions, kept by run and agent once the engine opened them, so the
 * Claude Code wrapper writes the very files the engine pinned.
 *
 * @example
 * const instructions = new WorkerInstructionFiles(new WorkerInstructions(readIndex));
 * workerClaudeCode(instructions);
 */
export class WorkerInstructionFiles implements HarnessInstructionSource {
  readonly #source: Pick<WorkerInstructions, "open">;
  readonly #files = new Map<string, readonly WorkerInstructionFile[]>();
  readonly #workingFolders = new Map<string, string>();

  constructor(source: Pick<WorkerInstructions, "open">) {
    this.#source = source;
  }

  async open(agent: HarnessAgent): Promise<WorkerOpenInstructions | null> {
    const key = filesKey(agent.runId, agent.agentId);
    this.#workingFolders.set(key, workingFolderOf(agent));
    const open = await this.#source.open(agent);
    if (open !== null) this.#files.set(key, open.files);
    return open;
  }

  /** The files the engine opened for the task's agent; none when it opened none. */
  filesOf(task: Pick<HarnessTask, "runId" | "agentId">): readonly WorkerInstructionFile[] {
    return this.#files.get(filesKey(task.runId, task.agentId)) ?? [];
  }

  /** The working folder of the task's agent, from its kept file; none when the engine opened nothing for it. */
  workingFolderOf(task: Pick<HarnessTask, "runId" | "agentId">): string | undefined {
    return this.#workingFolders.get(filesKey(task.runId, task.agentId));
  }
}

/** Reads the files of a working folder from the deployed snapshot, as `readWorkFiles` does. */
export type WorkFilesReader = (workingFolder: string) => Promise<readonly WorkFileText[]>;

/** Nothing on the Worker can ask a program in a container that hasn't started. */
const containerProbe: ProgramProbe = {
  ask: async (program) => ({
    status: "failed",
    path: program,
    error: "The Cloudflare Worker can't ask a program in the run's container before it starts.",
  }),
};

/** The writer outside a step: there is no container to write in. */
function noSession(): never {
  throw new Error("The Worker writes Claude Code's files only in a step's container.");
}

const noSessionWriter: SettingsFolderWriter = {
  read: async () => noSession(),
  write: async () => noSession(),
  list: async () => noSession(),
  remove: async () => noSession(),
  exists: async () => noSession(),
};

/** `writer`, which first runs `copy` once, before anything it does. */
function copyingFirst(
  writer: SettingsFolderWriter,
  copy: () => Promise<void>,
): SettingsFolderWriter {
  let copied: Promise<void> | undefined;
  const ready = (): Promise<void> => {
    copied ??= copy();
    return copied;
  };
  return {
    read: async (path) => {
      await ready();
      return writer.read(path);
    },
    write: async (path, text, options) => {
      await ready();
      await writer.write(path, text, options);
    },
    list: async (folder) => {
      await ready();
      return writer.list(folder);
    },
    remove: async (path) => {
      await ready();
      await writer.remove(path);
    },
    exists: async (path) => {
      await ready();
      return writer.exists(path);
    },
  };
}

/**
 * Claude Code on the Worker: `claudeCodeWebHarness` on POSIX paths, with each step's settings
 * written through `sessionSettingsFolder` in the run's container. Before the program's own
 * settings, the step's instruction files go into its instructions folder, and the agent's
 * working folder from the snapshot into `/work`, read whole and within its caps before anything
 * is written. The container is the fence, so Claude Code's own sandbox is never asked for.
 *
 * @example
 * harnesses: { "claude-code": workerClaudeCode(instructions, (folder) => readWorkFiles(definitions, folder)) },
 */
export function workerClaudeCode(
  instructions: WorkerInstructionFiles,
  readWork: WorkFilesReader,
): Harness {
  const parts = { probe: containerProbe, ownSandbox: async () => false, paths: posixPath };
  const harness = claudeCodeWebHarness({ ...parts, settings: noSessionWriter });
  return {
    ...harness,
    start(task, session, bridge) {
      const writer = sessionSettingsFolder(session);
      const settings = copyingFirst(writer, async () => {
        const folder = task.instructionsFolder;
        if (folder !== undefined) {
          for (const file of instructions.filesOf(task)) {
            await writer.write(posixPath.join(folder, file.name), file.text);
          }
        }
        // Every file is read and checked before the first one lands in /work; a write that
        // stops partway leaves no marker, so the next step copies again.
        const workingFolder = instructions.workingFolderOf(task);
        if (workingFolder === undefined || (await workCopyDone(session))) return;
        await copyWorkFiles(session, await readWork(workingFolder));
      });
      return claudeCodeWebHarness({ ...parts, settings }).start(task, session, bridge);
    },
  };
}
