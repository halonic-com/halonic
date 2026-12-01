import type { RoutineVersions } from "@halonicjs/app";
import { itemPathIn, shortRunId } from "@halonicjs/app";
import type { DefinitionSource } from "@halonicjs/ports";
import { describeTrigger, routineKey } from "@halonicjs/routines";
import { slugify, uniqueName } from "@halonicjs/std";
import {
  type NewRoutine,
  NothingToRun,
  type RoutineChanges,
  type RoutineHub,
  type RoutineListing,
  type RoutineMailbox,
  type RoutineNextTimes,
  type RoutineRef,
  type RoutineRun,
  type RoutineRuns,
  type RoutinesHost,
  type RoutineTarget,
  type RoutineTargetChoice,
  type RoutineView,
  type RunNowResult,
  type TrashedRoutine,
  type TriggerOwner,
  type TriggerRow,
  type WorkflowWithAgent,
} from "@halonicjs/studio-feature-routines/api";
import { type FolderLayout, filesOf, type LoadedWorkspace } from "@halonicjs/workspace";
import { editYaml } from "@halonicjs/yaml";
import { deleteWithUndo } from "../files/undoable-delete.ts";
import { type FolderItemFiles, loadFolderItems } from "../studio/folder-items.ts";
import {
  editsOf,
  newRoutineText,
  routineFolder,
  routineIdOf,
  routinePath,
  targetOfFile,
  triggerOfFile,
} from "./routine-files.ts";
import { listedVersionsAt, livenessOf, pageVersionsOf, runningOf } from "./routine-liveness.ts";
import {
  errorsOf,
  findRoutine,
  idOf,
  inputMissingOf,
  mailboxesOf,
  nameKey,
  type PlacedFile,
  refusedOf,
  routineFiles,
  routineGone,
  routineKeyOf,
  runsOf,
  skipOf,
  startedByOf,
  startsOwner,
  summaryOf,
  targetFound,
  targetName,
  targetProgramAgents,
  targetsOf,
  targetWithPrompt,
  workflowsWithAgent,
} from "./routine-reads.ts";
import { runLoadsOf } from "./routine-run-files.ts";
import { startRoutineNow } from "./routine-run-now.ts";
import { nextRunOf, nextTimesOf } from "./routine-times.ts";
import type { WorkspaceRoutinesParts } from "./workspace-routines-parts.ts";

/** How many of a routine's newest runs the Runs view lists. */
const RUNS_SHOWN = 20;

/**
 * The Routines feature's host (`studio.workspace-routines`), over the workspace's files: every
 * change is written to the routine files as one undo step, so the list, a new routine and an edit
 * work while the engine is stopped, and only `runNow` needs the engine.
 *
 * @example
 * services.provide(RoutinesHostService, new WorkspaceRoutines({ files, onChange, runs, timeZone, now }));
 */
export class WorkspaceRoutines implements RoutinesHost {
  readonly #parts: WorkspaceRoutinesParts;
  #hubs: readonly RoutineHub[] = [];
  /** The names of the routines read or made so far, by hub and id, for {@link WorkspaceRoutines.nameOf}. */
  readonly #names = new Map<string, string>();

  /** Present only when the app has an engine; see {@link RoutinesHost.runNow}. */
  runNow?: NonNullable<RoutinesHost["runNow"]>;
  /** Present only when the app can open Create version; see {@link RoutinesHost.makeLive}. */
  makeLive?: NonNullable<RoutinesHost["makeLive"]>;
  /** Present only when the app can show the trust check; see {@link RoutinesHost.askTrust}. */
  askTrust?: NonNullable<RoutinesHost["askTrust"]>;

  constructor(parts: WorkspaceRoutinesParts) {
    this.#parts = parts;
    const { engine, versionDialog, makeLivePaths, askTrust } = parts;
    if (engine !== undefined) {
      this.runNow = (ref) => this.#runNow(ref, engine);
    }
    if (versionDialog !== undefined) {
      // The routine's own file and what its run needs that no version has yet, so the version holds
      // nothing else the person changed; a first version holds every changed item but private
      // entries. Otherwise Run now's run finds no workflow (HAL-22201, HAL-22233).
      this.makeLive = async (ref, options) => {
        const path = this.#pathOf(ref);
        if (makeLivePaths === undefined) return versionDialog([path], options);
        const workspace = await this.#load();
        const file = findRoutine(workspace, ref);
        const runLoads = runLoadsOf(workspace, targetOfFile(file.value.run, file.hub));
        return versionDialog(await makeLivePaths(path, runLoads), options);
      };
    }
    if (askTrust !== undefined) {
      this.askTrust = askTrust;
    }
  }

  hubs(): readonly RoutineHub[] {
    return this.#hubs;
  }

  nameOf(ref: RoutineRef): string | undefined {
    return this.#names.get(nameKey(ref));
  }

  subscribe(listener: () => void): () => void {
    const stops = [
      this.#parts.onChange(listener),
      this.#parts.runs.subscribe(listener),
      this.#parts.onSkips?.(listener) ?? (() => undefined),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }

  async list(): Promise<readonly RoutineListing[]> {
    const [workspace, runs, trusted, versionsAt] = await Promise.all([
      this.#load(),
      this.#parts.runs.list(),
      this.#parts.trusted?.() ?? true,
      this.#listedVersionsAt(),
    ]);
    const now = this.#parts.now();
    const refused = await refusedOf(workspace, runs, this.#parts.skips);
    const listings = await Promise.all(
      routineFiles(workspace).map(async (file, index): Promise<RoutineListing> => {
        const own = runsOf(runs, routineKeyOf(file));
        const versions = await versionsAt(file.path);
        const routine = runningOf(file, versions);
        const target = targetOfFile(file.value.run, file.hub);
        return {
          hubId: file.hub,
          id: idOf(file),
          name: file.value.name,
          enabled: file.value.enabled,
          summary: summaryOf(workspace, routine, file.hub),
          targetName: targetName(workspace, file),
          nextRun: nextRunOf(routine, now, this.#parts.timeZone),
          changesNotLive: versions?.liveState.state === "not-live",
          neverLive: versions?.liveState.state === "never-versioned",
          targetKind: target.kind,
          targetFound: targetFound(workspace, target),
          problems: errorsOf(workspace, file),
          needsSignIn: false,
          needsYou: own.filter((run) => run.status === "waiting").length,
          pausedUntilTrusted: !trusted,
          ...refused[index],
        };
      }),
    );
    for (const listing of listings) this.#names.set(nameKey(listing), listing.name);
    return listings;
  }

  async read(ref: RoutineRef): Promise<RoutineView> {
    const workspace = await this.#load();
    const file = findRoutine(workspace, ref);
    const { value } = file;
    this.#names.set(nameKey(ref), value.name);
    const target = targetOfFile(value.run, file.hub);
    const programAgents = targetProgramAgents(workspace, target);
    const [versions, trusted] = await Promise.all([
      this.#versionsOf(file),
      this.#parts.trusted?.() ?? true,
    ]);
    return {
      ...ref,
      name: value.name,
      enabled: value.enabled,
      trigger: triggerOfFile(value.trigger),
      triggerSentence: describeTrigger(value.trigger),
      summary: summaryOf(workspace, runningOf(file, versions), file.hub),
      targetName: targetName(workspace, file),
      target,
      targetState: targetFound(workspace, target) ? "ready" : "not-found",
      startsProgram: programAgents.length > 0,
      programAgents,
      overlap: value.overlap,
      catchUp: value.catchUp,
      file: file.path,
      ...livenessOf(workspace, file, versions),
      // The row's errors, so the page says why it can't start as the row does (HAL-15300).
      problems: errorsOf(workspace, file),
      inputMissing: inputMissingOf(workspace, file),
      startErrors: errorsOf(workspace, file),
      pausedUntilTrusted: !trusted,
    };
  }

  async targets(ref: RoutineRef): Promise<readonly RoutineTargetChoice[]> {
    const workspace = await this.#load();
    findRoutine(workspace, ref);
    return targetsOf(workspace, ref.hubId);
  }

  async mailboxes(ref: RoutineRef): Promise<readonly RoutineMailbox[]> {
    const workspace = await this.#load();
    findRoutine(workspace, ref);
    return mailboxesOf(workspace, ref.hubId);
  }

  /** Writes the fields present as edits of the routine's file, which keep its comments and layout. */
  async save(ref: RoutineRef, changes: RoutineChanges): Promise<void> {
    const workspace = await this.#load();
    const file = findRoutine(workspace, ref);
    const path = this.#pathOf(ref);
    const text = await this.#parts.files.read(path);
    if (text === null) throw routineGone();
    const edited = editYaml(text, editsOf(changes, file.value, ref.hubId));
    if (!edited.ok)
      throw new Error(`The routine file ${path} can't be changed: ${edited.error.message}`);
    this.#parts.files.change(`Changed routine ${changes.name ?? file.value.name}`, {
      [path]: edited.value.text,
    });
    if (changes.name !== undefined) this.#names.set(nameKey(ref), changes.name);
  }

  async nextTimes(ref: RoutineRef, count: number): Promise<RoutineNextTimes> {
    const workspace = await this.#load();
    const file = findRoutine(workspace, ref);
    const routine = runningOf(file, await this.#versionsOf(file));
    return nextTimesOf(ref.hubId, routine, count, this.#parts);
  }

  async runs(ref: RoutineRef): Promise<RoutineRuns> {
    const workspace = await this.#load();
    const { value } = findRoutine(workspace, ref);
    const key = routineKey({ hub: ref.hubId, routine: value });
    const runs = runsOf(await this.#parts.runs.list(), key)
      .slice(0, RUNS_SHOWN)
      .map(
        (summary): RoutineRun => ({
          runId: summary.id,
          shortId: shortRunId(summary.id),
          startedAt: summary.startedAt,
          outcome: summary.status,
          startedBy: startedByOf(summary),
        }),
      );
    const stored = (await this.#parts.skips?.(key)) ?? [];
    return { runs, skips: stored.map(skipOf) };
  }

  /**
   * Deletes the routine's file as one change, with the way back of {@link deleteWithUndo}: it puts
   * the routine back after later changes too, unless a file has taken its place.
   */
  async trash(ref: RoutineRef): Promise<TrashedRoutine> {
    const { files } = this.#parts;
    const workspace = await this.#load();
    const { value } = findRoutine(workspace, ref);
    return deleteWithUndo(files, {
      paths: [this.#pathOf(ref)],
      what: `routine ${value.name}`,
    });
  }

  async starterTarget(hubId: string): Promise<RoutineTargetChoice | undefined> {
    const choices = targetsOf(await this.#load(), hubId);
    // Workflows first, as the hub lists them; the hub's first agent when it has none.
    return choices.find((one) => one.kind === "workflow") ?? choices[0];
  }

  async create({ name, hubId, prompt = "" }: NewRoutine): Promise<RoutineRef> {
    // The hubs are known once the workspace has loaded.
    await this.#load();
    if (!this.#hubs.some((hub) => hub.id === hubId)) {
      throw new Error(`The workspace has no hub "${hubId}".`);
    }
    const choice = await this.starterTarget(hubId);
    if (choice === undefined) throw new NothingToRun();
    return this.#write(name, hubId, targetWithPrompt(choice, prompt));
  }

  async startingRoutines(owner: TriggerOwner): Promise<readonly TriggerRow[]> {
    const workspace = await this.#load();
    const now = this.#parts.now();
    const files = routineFiles(workspace).filter(
      (file) => file.hub === owner.hubId && startsOwner(file, owner),
    );
    const versionsAt = await this.#listedVersionsAt();
    const rows = await Promise.all(
      files.map(async (file): Promise<TriggerRow> => {
        const routine = runningOf(file, await versionsAt(file.path));
        return {
          hubId: file.hub,
          id: idOf(file),
          name: file.value.name,
          enabled: file.value.enabled,
          sentence: describeTrigger(routine.trigger),
          nextRun: nextRunOf(routine, now, this.#parts.timeZone),
        };
      }),
    );
    return rows.sort((first, second) => first.name.localeCompare(second.name));
  }

  async ownerName(owner: TriggerOwner): Promise<string | undefined> {
    return (await this.#owner(owner))?.name;
  }

  async addTrigger(owner: TriggerOwner, prompt = ""): Promise<RoutineRef> {
    const choice = await this.#owner(owner);
    if (choice === undefined)
      throw new Error(`The hub "${owner.hubId}" has no ${owner.kind} "${owner.id}".`);
    return this.#write(choice.name, owner.hubId, targetWithPrompt(choice, prompt));
  }

  async workflowsWithAgent(agent: TriggerOwner): Promise<readonly WorkflowWithAgent[]> {
    return workflowsWithAgent(await this.#load(), agent);
  }

  /** The workflow or agent a Triggers section is on, as its hub lists it. */
  async #owner(owner: TriggerOwner): Promise<RoutineTargetChoice | undefined> {
    return targetsOf(await this.#load(), owner.hubId).find(
      (one) => one.kind === owner.kind && one.id === owner.id,
    );
  }

  /** Writes a new manual routine that starts `target`, with an id taken from `name` (`-2` when the hub has it). */
  async #write(name: string, hubId: string, target: RoutineTarget): Promise<RoutineRef> {
    const folder = itemPathIn(this.#layout, routineFolder(hubId));
    const taken = (await this.#parts.files.list(folder)).flatMap(
      (path) => routineIdOf(folder, path) ?? [],
    );
    const id = uniqueName(slugify(name), taken);
    const ref = { hubId, id };
    this.#parts.files.change(`Created routine ${name}`, {
      [this.#pathOf(ref)]: newRoutineText(name, target),
    });
    this.#names.set(nameKey(ref), name);
    return ref;
  }

  async #runNow(
    ref: RoutineRef,
    engine: NonNullable<WorkspaceRoutinesParts["engine"]>,
  ): Promise<RunNowResult> {
    const view = await this.read(ref);
    const { value } = findRoutine(await this.#load(), ref);
    if (this.#parts.trusted !== undefined && !(await this.#parts.trusted())) {
      return { started: false, refusal: { reason: "not-trusted" } };
    }
    if (view.targetState === "not-found") {
      return { started: false, refusal: { reason: "target-not-found" } };
    }
    return startRoutineNow({ hub: ref.hubId, routine: value }, engine, this.#parts.now());
  }

  /** The versions of one routine, for its page and Next: a history that can't be read rejects, so the page says why ({@link pageVersionsOf}). */
  async #versionsOf(file: PlacedFile): Promise<RoutineVersions | undefined> {
    return pageVersionsOf(this.#parts.liveness, file.path);
  }

  /** The versions of every routine a list shows, from one read; see {@link listedVersionsAt}. */
  #listedVersionsAt() {
    const { liveness, reportError } = this.#parts;
    return listedVersionsAt(
      liveness,
      reportError ?? ((error) => console.error("Reading which routines are live", error)),
    );
  }

  /** Loads the workspace from its files as they are now, and keeps its hubs for {@link WorkspaceRoutines.hubs}. */
  async #load(): Promise<LoadedWorkspace> {
    const workspace = await loadFolderItems(this.#parts.files, this.#layout, routinesSource);
    this.#hubs = filesOf(workspace, "hub").map((file) => ({
      id: file.value.id,
      name: file.value.name,
    }));
    return workspace;
  }

  get #layout(): FolderLayout {
    return this.#parts.layout ?? "workspace-project";
  }

  /** Where the routine's file is in the open folder. */
  #pathOf(ref: RoutineRef): string {
    return itemPathIn(this.#layout, routinePath(ref));
  }
}

/** The workspace's hubs, its root `workflows` folder, where routines live, and its root `library`, where shared connectors are, with unsaved changes applied. */
function routinesSource(files: FolderItemFiles): DefinitionSource {
  return {
    location: "workspace:unsaved",
    list: async () => [
      ...(await files.list("hubs")),
      ...(await files.list("workflows")),
      ...(await files.list("library")),
    ],
    read: (path) => files.read(path),
    version: async () => "unsaved",
  };
}
