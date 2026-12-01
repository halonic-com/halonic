import { stateAgentsOf } from "@halonicjs/adapter-workspace-models";
import { itemPathIn } from "@halonicjs/app";
import { KindedError, slugify, uniqueName } from "@halonicjs/std";
import type { TryItChanges } from "@halonicjs/studio-feature-agents/api";
import {
  type NewWorkflow,
  type RemovedStep,
  type StartRefusal,
  startRefusalOf,
  type TrashedWorkflow,
  type WorkflowArrowChange,
  type WorkflowConfiguration,
  type WorkflowHub,
  type WorkflowListing,
  type WorkflowRef,
  type WorkflowRemoval,
  type WorkflowStepChange,
  type WorkflowsHost,
  type WorkflowTests,
  type WorkflowUsers,
  type WorkflowView,
} from "@halonicjs/studio-feature-workflows/api";
import { type FolderLayout, filesOf } from "@halonicjs/workspace";
import { editYaml, readYaml, type YamlEdit } from "@halonicjs/yaml";
import { workflowRefusalOf } from "../engine/page-refusal.ts";
import { checkedSource } from "../library/workspace-library-items.ts";
import { hubFilesFor } from "../studio/first-hub.ts";
import { loadFolderItems } from "../studio/folder-items.ts";
import { programOf } from "./step-program.ts";
import { undoWhileNewest } from "./undo-while-newest.ts";
import {
  arrowChangeLabel,
  arrowEdits,
  arrowToNewStep,
  checkArrowChange,
  writtenArrows,
} from "./workflow-arrow-edits.ts";
import { cantChange, cantPutBack, firstStep, stepGone, workflowGone } from "./workflow-errors.ts";
import {
  endedIn,
  newWorkflowText,
  testFile,
  withTestCase,
  workflowFolder,
  workflowSuffix,
} from "./workflow-files.ts";
import { workflowListingsOf } from "./workflow-listing.ts";
import { workflowProblemsOf } from "./workflow-problems.ts";
import { arrowRemovalEdits, stepRemovalEdits } from "./workflow-removal-edits.ts";
import { stepEdits } from "./workflow-step-edits.ts";
import { trashWorkflowFiles, workflowFilesOf, workflowUsersOf } from "./workflow-trash.ts";
import { arrowsOf, stepsOf } from "./workflow-view.ts";
import { WorkspaceWorkflowTests } from "./workspace-workflow-tests.ts";
import type { WorkspaceWorkflowsParts } from "./workspace-workflows-parts.ts";

/**
 * The Workflows feature's host (`studio.workspace-workflows`), over the workspace's files: the list
 * reads the files with their unsaved changes, so a new workflow shows at once, and a new workflow is
 * one undoable change that saves itself like any other. Only `startRun` needs the engine, which
 * opens on the first run.
 *
 * @example
 * services.provide(WorkflowsHostService, new WorkspaceWorkflows({ files, onChange, runs }));
 */
export class WorkspaceWorkflows implements WorkflowsHost {
  readonly #parts: WorkspaceWorkflowsParts;
  #hubs: readonly WorkflowHub[] = [];
  /** The names of the workflows read or made so far, by hub and id, for {@link WorkspaceWorkflows.nameOf}. */
  readonly #names = new Map<string, string>();
  /** Who hears that a name was learned or changed, so a tab opened before the read follows it. */
  readonly #nameListeners = new Set<() => void>();
  readonly #tests = new WorkspaceWorkflowTests();

  readonly folder: string | undefined;

  /** Present only when the page has an engine; see {@link WorkflowsHost.startRun}. */
  startRun?: NonNullable<WorkflowsHost["startRun"]>;
  /** Present only when the app can show the trust check; see {@link WorkflowsHost.askTrust}. */
  askTrust?: NonNullable<WorkflowsHost["askTrust"]>;
  /** Present only when the app can tell; see {@link WorkflowsHost.onTrusted}. */
  onTrusted?: NonNullable<WorkflowsHost["onTrusted"]>;
  /** Present with `startRun`; see {@link WorkflowsHost.startRefusal}. */
  startRefusal?: (ref: WorkflowRef) => Promise<StartRefusal | undefined>;

  constructor(parts: WorkspaceWorkflowsParts) {
    this.#parts = parts;
    this.folder = parts.folder;
    const { engine, askTrust, onTrusted } = parts;
    if (askTrust !== undefined) {
      this.askTrust = askTrust;
    }
    if (onTrusted !== undefined) {
      this.onTrusted = onTrusted;
    }
    if (engine !== undefined) {
      this.startRun = async ({ hubId, id }, input) => {
        // The engine reads the files on disk: wait for a pending save, so a new workflow has its file.
        await this.#saved();
        const { id: runId } = await engine.startRun({ hubId, workflowId: id }, input);
        return { runId };
      };
      // The engine's own check, on the files as the page shows them.
      this.startRefusal = async ({ hubId, id }) => {
        const refusal = workflowRefusalOf(
          await this.#load(),
          { hubId, workflowId: id },
          engine.pageRuns,
        );
        return refusal === undefined ? undefined : startRefusalOf(refusal);
      };
    }
  }

  /** Waits for the pending save; a failed one is why the run doesn't start (R1, HAL-10622). */
  async #saved(): Promise<void> {
    const { settle } = this.#parts;
    if (settle === undefined) return;
    try {
      await settle();
    } catch {
      // The reason of the failure is on the save's own toast; the run says only what didn't happen.
      // The save covers the whole workspace, so any file can be the one that failed.
      throw new KindedError("unavailable", "The workspace couldn't be saved.");
    }
  }

  /** The hubs the last {@link WorkspaceWorkflows.list} found; none before the first one. */
  hubs(): readonly WorkflowHub[] {
    return this.#hubs;
  }

  nameOf({ hubId, id }: WorkflowRef): string | undefined {
    return this.#names.get(`${hubId}/${id}`);
  }

  async list(): Promise<readonly WorkflowListing[]> {
    const [workspace, runs] = await Promise.all([this.#load(), this.#parts.runs.list()]);
    const listings = workflowListingsOf(workspace, runs);
    this.#learnNames(listings);
    return listings;
  }

  /** Reads one workflow from its file, with unsaved changes applied; throws when the hub has no such workflow. */
  async read({ hubId, id }: WorkflowRef): Promise<WorkflowView> {
    const workspace = await this.#load();
    const file = filesOf(workspace, "workflow").find(
      (one) => one.hub === hubId && one.value.id === id,
    );
    if (file === undefined) throw workflowGone();
    const { value } = file;
    this.#learnNames([{ hubId, id, name: value.name }]);
    const stateAgents = stateAgentsOf(workspace, { hubId, workflowId: id });
    return {
      hubId,
      id,
      name: value.name,
      initial: value.initial,
      steps: stepsOf(value, (stepId) => programOf(stateAgents.get(stepId))),
      arrows: arrowsOf(value),
      layout: value.layout,
      agents: filesOf(workspace, "agent")
        .filter((agent) => agent.hub === hubId)
        .map((agent) => ({ id: agent.value.id, name: agent.value.name })),
    };
  }

  /** Watches the workflow's changes to review for its tests; nothing to watch without the review service. */
  watchTryItChanges(ref: WorkflowRef, listener: (changes: TryItChanges) => void): () => void {
    const watch = this.#parts.tryItChanges;
    if (watch === undefined) return () => {};
    return watch(async () => (await this.configuration(ref)).file, listener);
  }

  /** One workflow's settings and the problems the checks found in its file, with unsaved changes applied. */
  async configuration({ hubId, id }: WorkflowRef): Promise<WorkflowConfiguration> {
    const workspace = await this.#load();
    const file = filesOf(workspace, "workflow").find(
      (one) => one.hub === hubId && one.value.id === id,
    );
    if (file === undefined) throw workflowGone();
    const { value } = file;
    return {
      hubId,
      id,
      name: value.name,
      description: value.description,
      initial: value.initial,
      stepIds: Object.keys(value.states),
      file: file.path,
      request: value.start && {
        label: value.start.label,
        fields: [{ name: value.start.field }],
      },
      problems: workflowProblemsOf(workspace, file),
    };
  }

  /** The cases of the workflow's test files, with the results of their last run in this window. */
  async tests(ref: WorkflowRef): Promise<WorkflowTests> {
    return this.#tests.of(await this.#load(), ref);
  }

  /** Runs the workflow's tests on what's saved, with the test model of `halonic test`. */
  async runTests(
    ref: WorkflowRef,
    onResult: (index: number, passed: boolean) => void,
  ): Promise<WorkflowTests> {
    await this.#saved();
    return this.#tests.run(await this.#load(), ref, onResult);
  }

  /**
   * Adds the run as a case to the workflow's test file: the run's input, and the step the run ended
   * in as `expect.final`. The file is made when the workflow has none. It is one undoable change,
   * and other cases and comments in the file stay as they are.
   */
  async saveRunAsTest(ref: WorkflowRef, runId: string, name: string): Promise<void> {
    await this.read(ref);
    const summary = (await this.#parts.runs.list()).find(
      (one) => one.summary.id === runId,
    )?.summary;
    const started = (await this.#parts.runs.log(runId)).find(
      (event) => event.type === "run.started",
    );
    if (summary === undefined || started === undefined) {
      throw new Error(`The run ${runId} has no log to save as a test.`);
    }
    if (summary.hubId !== ref.hubId || summary.workflowId !== ref.id) {
      throw new Error(`The run ${runId} is not a run of the workflow "${ref.id}".`);
    }
    const final = endedIn(runId, summary.state);
    const testCase = { name, input: started.input, expect: { final } };
    const path = itemPathIn(this.#layout, testFile(ref));
    const text = withTestCase(path, await this.#parts.files.read(path), ref.id, testCase);
    this.#parts.files.change(`Saved a run as the test ${name}`, { [path]: text });
  }

  /**
   * Adds the step at the end of the file's steps, with its place in `layout`, and the arrow from
   * the picked step `from` that {@link arrowToNewStep} decides on, as one undoable change; the file
   * keeps its comments and the order of its keys.
   */
  async addStep(
    ref: WorkflowRef,
    type: "task" | "wait",
    at: { readonly x: number; readonly y: number },
    from?: string,
  ): Promise<string> {
    const { file, text } = await this.#fileOf(ref);
    const stepIds = Object.keys(file.value.states);
    const id = uniqueName(type === "wait" ? "wait" : "step", stepIds, { numbered: true });
    const edits: YamlEdit[] = [
      { kind: "set", path: ["states", id], value: type === "wait" ? { type: "wait" } : {} },
      { kind: "set", path: ["layout", id], value: { x: at.x, y: at.y } },
    ];
    if (from !== undefined) {
      const picked = Object.hasOwn(file.value.states, from) ? file.value.states[from] : undefined;
      if (picked === undefined) throw stepGone(from);
      const read = readYaml(text);
      const written = read.ok ? writtenArrows(read.value.data, from) : undefined;
      edits.push(...arrowToNewStep(from, picked, written, id));
    }
    this.#edit(file.path, text, `Added step ${id} to workflow ${file.value.name}`, edits);
    return id;
  }

  /** Takes `layout` out of the workflow's file, as one undoable change; writes nothing when it has none. */
  async resetLayout(ref: WorkflowRef): Promise<void> {
    const { file, text } = await this.#fileOf(ref);
    if (Object.keys(file.value.layout).length === 0) return;
    this.#edit(file.path, text, `Laid out workflow ${file.value.name} again`, [
      { kind: "delete", path: ["layout"] },
    ]);
  }

  /** Writes `edits` of the file at `path` (now `text`) as one undoable change, once `check` passes. */
  #edit(
    path: string,
    text: string,
    label: string,
    edits: readonly YamlEdit[],
    check?: (edited: string) => void,
  ): void {
    if (edits.length === 0) return;
    const edited = editYaml(text, edits);
    if (!edited.ok) throw cantChange();
    check?.(edited.value.text);
    this.#parts.files.change(label, { [path]: edited.value.text });
  }

  /** The path of the workflow's file; throws `not_found` when the workflow isn't there. */
  async filePath(ref: WorkflowRef): Promise<string> {
    return (await this.#fileOf(ref)).file.path;
  }

  /** The workflow's file, as read and as text; throws `not_found` when the hub has no such workflow. */
  async #fileOf({ hubId, id }: WorkflowRef) {
    const workspace = await this.#load();
    const file = filesOf(workspace, "workflow").find(
      (one) => one.hub === hubId && one.value.id === id,
    );
    if (file === undefined) throw workflowGone();
    const text = await this.#parts.files.read(file.path);
    if (text === null) throw workflowGone();
    return { file, text };
  }

  /**
   * Edits the step in the workflow's file in place, so comments and the order of its keys stay, as
   * one undoable change (see {@link stepEdits}).
   */
  async changeStep(ref: WorkflowRef, stepId: string, change: WorkflowStepChange): Promise<void> {
    const { file, text } = await this.#fileOf(ref);
    const state = Object.hasOwn(file.value.states, stepId) ? file.value.states[stepId] : undefined;
    if (state === undefined) throw stepGone(stepId);
    this.#edit(
      file.path,
      text,
      `Changed step ${stepId} of workflow ${file.value.name}`,
      stepEdits(stepId, state, change),
    );
  }

  /**
   * Adds, moves or changes an arrow in the step's `on` list in place, so comments stay, as one
   * undoable change (see {@link arrowEdits}). A change the format doesn't take isn't written.
   */
  async changeArrows(ref: WorkflowRef, stepId: string, change: WorkflowArrowChange): Promise<void> {
    const { file, text } = await this.#fileOf(ref);
    const state = Object.hasOwn(file.value.states, stepId) ? file.value.states[stepId] : undefined;
    if (state === undefined) throw stepGone(stepId);
    if (state.type === "final") {
      throw new KindedError(
        "invalid_input",
        `Step "${stepId}" ends the workflow, so it has no arrows.`,
      );
    }
    const read = readYaml(text);
    const written = read.ok ? writtenArrows(read.value.data, stepId) : undefined;
    const edits = arrowEdits(stepId, Object.keys(file.value.states), written, change);
    const label = arrowChangeLabel(stepId, file.value.name, change);
    this.#edit(file.path, text, label, edits, (edited) => checkArrowChange(edited, file.value.id));
  }

  /** Moves the workflow's file and its test files to the trash as one change ({@link trashWorkflowFiles}). */
  async trash(ref: WorkflowRef): Promise<TrashedWorkflow> {
    const files = workflowFilesOf(await this.#load(), ref);
    if (files === undefined) throw workflowGone();
    return trashWorkflowFiles(this.#parts.files, files);
  }

  /** What runs the workflow, as {@link workflowUsersOf} counts it. */
  async referencesTo(ref: WorkflowRef): Promise<WorkflowUsers> {
    return workflowUsersOf(await this.#load(), ref);
  }

  /**
   * Takes the step out of the workflow's file, with its place and every arrow into it, as one
   * undoable change (see {@link stepRemovalEdits}). The first step stays until another is picked.
   */
  async removeStep(ref: WorkflowRef, stepId: string): Promise<RemovedStep> {
    const { file, text } = await this.#fileOf(ref);
    if (!Object.hasOwn(file.value.states, stepId)) throw stepGone(stepId);
    if (file.value.initial === stepId) throw firstStep();
    const read = readYaml(text);
    if (!read.ok) throw cantChange();
    const stepIds = Object.keys(file.value.states);
    const { edits, arrows } = stepRemovalEdits(read.value.data, stepId, stepIds);
    this.#edit(file.path, text, `Removed step ${stepId} from workflow ${file.value.name}`, edits);
    return { arrows, undo: undoWhileNewest(this.#parts.files, cantPutBack()) };
  }

  /** Takes one arrow out of the step's `on` list in place, as one undoable change. */
  async removeArrow(
    ref: WorkflowRef,
    stepId: string,
    index: number,
    to: string,
  ): Promise<WorkflowRemoval> {
    const { file, text } = await this.#fileOf(ref);
    if (!Object.hasOwn(file.value.states, stepId)) throw stepGone(stepId);
    const read = readYaml(text);
    if (!read.ok) throw cantChange();
    const edits = arrowRemovalEdits(stepId, writtenArrows(read.value.data, stepId), index, to);
    const label = `Removed an arrow of step ${stepId} in workflow ${file.value.name}`;
    this.#edit(file.path, text, label, edits);
    return { undo: undoWhileNewest(this.#parts.files, cantPutBack()) };
  }

  subscribe(listener: () => void): () => void {
    this.#nameListeners.add(listener);
    const stops = [this.#parts.onChange(listener), this.#parts.runs.subscribe(listener)];
    return () => {
      this.#nameListeners.delete(listener);
      for (const stop of stops) stop();
    };
  }

  /**
   * Keeps the names for {@link WorkspaceWorkflows.nameOf} and tells subscribers once when one is
   * new or changed: a tab opened before the first read shows the id until then (L14, HAL-12730).
   */
  #learnNames(named: readonly { hubId: string; id: string; name: string }[]): void {
    let learned = false;
    for (const { hubId, id, name } of named) {
      const key = `${hubId}/${id}`;
      if (this.#names.get(key) === name) continue;
      this.#names.set(key, name);
      learned = true;
    }
    if (!learned) return;
    for (const listener of [...this.#nameListeners]) listener();
  }

  /**
   * Sets the workflow's `name` in its file, so comments and the order of its keys stay, as one
   * undoable change; the id and the file's path stay. Throws `conflict` when another workflow of the
   * hub has the name, whatever its case.
   */
  async rename(ref: WorkflowRef, name: string): Promise<void> {
    const trimmed = name.trim();
    if (trimmed === "") throw new KindedError("invalid_input", "A workflow needs a name.");
    const workspace = await this.#load();
    const inHub = filesOf(workspace, "workflow").filter((one) => one.hub === ref.hubId);
    const file = inHub.find((one) => one.value.id === ref.id);
    if (file === undefined) throw workflowGone();
    const other = inHub.find(
      (one) => one.value.id !== ref.id && one.value.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (other !== undefined) {
      throw new KindedError("conflict", `A workflow called ${other.value.name} already exists.`);
    }
    const text = await this.#parts.files.read(file.path);
    if (text === null) throw workflowGone();
    this.#edit(file.path, text, `Renamed workflow ${file.value.name} to ${trimmed}`, [
      { kind: "set", path: ["name"], value: trimmed },
    ]);
    this.#learnNames([{ hubId: ref.hubId, id: ref.id, name: trimmed }]);
  }

  /** Creates the workflow in `hubId` (the Default hub too when there is none yet), its `start` running
   * the hub's first agent by id; throws `not_found` for any other hub, so no stray folder is made. */
  async create({ name, hubId }: NewWorkflow): Promise<WorkflowRef> {
    const workspace = await this.#load();
    const hubFiles = hubFilesFor(workspace.issues, this.#hubs, hubId, this.#layout);
    const folder = itemPathIn(this.#layout, workflowFolder(hubId));
    const taken = (await this.#parts.files.list(folder))
      .filter((path) => path.startsWith(`${folder}/`) && path.endsWith(workflowSuffix))
      .map((path) => path.slice(folder.length + 1, -workflowSuffix.length))
      .filter((id) => !id.includes("/"));
    const id = uniqueName(slugify(name), taken);
    const [agentId] = filesOf(workspace, "agent")
      .filter((file) => file.hub === hubId)
      .map((file) => file.value.id)
      .sort();
    this.#parts.files.change(`Created workflow ${name}`, {
      ...hubFiles,
      [`${folder}/${id}${workflowSuffix}`]: newWorkflowText(id, name, agentId),
    });
    this.#names.set(`${hubId}/${id}`, name);
    return { hubId, id };
  }

  get #layout(): FolderLayout {
    return this.#parts.layout ?? "workspace-project";
  }

  /** Loads the workspace from its files as they are now, and keeps its hubs for {@link WorkspaceWorkflows.hubs}. */
  async #load() {
    // The checks' files, so an agent's `model:` alias is checked against models.yaml.
    const workspace = await loadFolderItems(this.#parts.files, this.#layout, checkedSource);
    this.#hubs = filesOf(workspace, "hub").map((file) => ({
      id: file.value.id,
      name: file.value.name,
    }));
    return workspace;
  }
}
