import {
  type LiveState,
  type LiveStateInput,
  type LiveVersion,
  liveState,
  type RoutineVersions,
  routineVersions,
} from "@halonicjs/app";
import { type DefinitionSource, isPrivateWorkspacePath, type VcsChange } from "@halonicjs/ports";
import type { ChangesSource, Version } from "@halonicjs/studio-feature-source-control/api";
import { placeOf } from "@halonicjs/workspace";

/** What {@link WorkspaceLiveness} reads. */
export interface WorkspaceLivenessParts {
  /** The workspace's history: what changed since the last version, a changed file in it, and the last version. */
  readonly history: Pick<ChangesSource, "read" | "readTexts" | "readHistory">;
  /** The folder's saved files, which are what a new version would hold. */
  readonly saved: DefinitionSource;
}

/** The routine at a path from the workspace folder, as one read of the live version has it and as it is saved. */
export type RoutineVersionsAt = (path: string) => Promise<RoutineVersions>;

/**
 * Whether an item's saved file is what runs (core's `app.live-state`), read from the workspace's
 * history through the shell's `git`. Each call reads the live version afresh, so a new version or
 * a saved change shows on the next read.
 *
 * @example
 * const liveness = new WorkspaceLiveness({ history: changes, saved: store });
 * const state = await liveness.liveState("agents/briefing.agent.yaml");
 */
export class WorkspaceLiveness {
  readonly #parts: WorkspaceLivenessParts;

  constructor(parts: WorkspaceLivenessParts) {
    this.#parts = parts;
  }

  /** The live state of the file at `path`, from the workspace folder. */
  async liveState(path: string): Promise<LiveState> {
    return liveState(await this.#input(), path);
  }

  /**
   * Reads the live version once, then gives the routine at any path as that version has it and as
   * it is saved. A list asks for every routine from one read, not one read of the history each
   * (HAL-15370).
   */
  async routineVersionsAt(): Promise<RoutineVersionsAt> {
    const input = await this.#input();
    return (path) => routineVersions(input, path);
  }

  /**
   * The items Make live puts in Create version for the item at `path`, private entries such as
   * `.env` always left out. A run reads the whole workspace at the newest version
   * (`app.runs-read-latest-version`), so a version of only a routine's file can leave its run
   * without its workflow, agents or provider. While the workspace has no version, every changed
   * item goes in (HAL-22201). Once it has one, the item and the changed items `runLoads` names
   * that the last version doesn't have, such as a new workflow (HAL-22233); a changed workflow or
   * agent the last version has runs as that version has it, so it stays out. When a new item goes
   * in, so do the changed other files the run loads that the last version has, such as
   * `models.yaml`: a new agent may use an alias or provider only the saved file has (HAL-22310).
   */
  async makeLivePaths(
    path: string,
    runLoads: (path: string) => boolean,
  ): Promise<readonly string[]> {
    const { history } = this.#parts;
    const changes = await history.read();
    if (changes.kind !== "ready") return [path];
    const [last] = await history.readHistory(1);
    const hasNewItem = changes.changes.some(
      (change) => notInLastVersion(change) && runLoads(change.path),
    );
    // A file with staged and unstaged edits is two changes; it goes in once.
    const wanted = changes.changes
      .filter(
        (change) =>
          last === undefined ||
          (runLoads(change.path) &&
            (notInLastVersion(change) || (hasNewItem && isEditedSetting(change)))),
      )
      .map((change) => change.path)
      .filter((one, index, all) => !isPrivateWorkspacePath(one) && all.indexOf(one) === index);
    return wanted.includes(path) ? wanted : [path, ...wanted];
  }

  /**
   * The live version and a way to read its files. Git's allow-list has no `show`, so a file of the
   * live version comes from `git diff HEAD`, as the Changes page reads it; `readAt` therefore only
   * answers for the live version, the one commit `liveState` asks it about.
   */
  async #input(): Promise<LiveStateInput> {
    const { history, saved } = this.#parts;
    const changes = await history.read();
    if (changes.kind !== "ready") return { live: { kind: "history-off" }, vcs: noVersions, saved };
    const [last] = await history.readHistory(1);
    if (last === undefined) return { live: { kind: "none-yet" }, vcs: noVersions, saved };
    return {
      live: liveVersionOf(last),
      vcs: { readAt: (_version, path) => this.#readLive(changes.changes, path) },
      saved,
    };
  }

  /** The file at `path` in the last version, `null` when that version doesn't have it. */
  async #readLive(changes: readonly VcsChange[], path: string): Promise<string | null> {
    const change = changes.find((one) => one.path === path || one.from === path);
    // Unchanged since the last version, so the saved file is the live one.
    if (change === undefined) return this.#parts.saved.read(path);
    // Renamed to `path` since: the last version had the file under its old name only.
    if (change.path === path && change.from !== undefined) return null;
    return (await this.#parts.history.readTexts(change)).before;
  }
}

/** The live version a version of the Changes page's history is. */
function liveVersionOf(version: Version): LiveVersion {
  return {
    kind: "commit",
    commit: {
      hash: version.id,
      author: version.author,
      date: new Date(version.at).toISOString(),
      message: version.name,
    },
  };
}

/** Whether a changed item's path is in no version yet: new, or the new name of a renamed file. */
function notInLastVersion(change: VcsChange): boolean {
  return change.status === "untracked" || change.status === "added" || change.status === "renamed";
}

/**
 * Whether a changed item is an edit, kept, to a file the last version has that holds names other
 * files use, such as `models.yaml`, a provider or the hub's file: anything but a workflow or agent.
 */
function isEditedSetting(change: VcsChange): boolean {
  if (change.status !== "modified") return false;
  const kind = placeOf(change.path)?.kind;
  return kind !== "workflow" && kind !== "agent";
}

/** The history of a workspace with no version to read: `liveState` never asks it. */
const noVersions: LiveStateInput["vcs"] = {
  readAt: () => Promise.reject(new Error("This workspace has no version to read.")),
};
