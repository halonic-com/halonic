/**
 * The services and types other features may use. Features import each
 * other only through this file. The app provides `RunsSourceService` for
 * each open workspace; the Runs list, the run page and Home read it. The
 * Runs feature keeps one `RunsList` per workspace (`RunsListService`) that
 * other features read instead of listing the runs again.
 */
import type { WorkspaceModels } from "@halonicjs/app/run-failure";
import type { LoggedInstructionPin, RunEvent, RunSummary } from "@halonicjs/events";
import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";

export { type AllRunsFeed, type AllRunsFeedState, AllRunsService } from "./app/all-runs-feed.ts";
export {
  type AllRunsRow,
  type RowNotice,
  type TeamRowContext,
  type TeamRunFields,
  teamAppRun,
  workflowAppRun,
} from "./app/source-rows.ts";
export { workspaceRunSource } from "./app/workspace-runs.ts";
export { chatFailureLine } from "./chat-failure-line.ts";
export {
  type RunModelPath,
  runModelPath,
  type SampleCandidate,
  sampleAnswersWord,
  useRunModelPath,
  useSampleRuns,
} from "./list/run-model-path.ts";
export {
  costParts,
  type RunChip,
  type RunRow,
  runRow,
  startedBy,
  took,
} from "./list/run-row.ts";
export type { WorkflowRef } from "./list/runs-filter.ts";
export {
  type ApiOff,
  apiOffOf,
  type CurrentApiOff,
  currentApiOffs,
  type GoogleApi,
} from "./run-view/api-off.ts";
export { RunCardReceipt, type RunCardReceiptProps } from "./run-view/card-receipt.tsx";
export { type RunLogRead, useRunLog } from "./run-view/every-step.tsx";
export { openModelsOf } from "./run-view/open-models.ts";
export {
  type RunCanvasHost,
  type RunCanvasProps,
  RunCanvasService,
} from "./run-view/run-canvas-service.tsx";
export { type RunEnd, runFailureLine, useRunEnd } from "./run-view/run-end.ts";
export { RunView } from "./run-view/run-page.tsx";
export { RunsList, RunsListService, type RunsListState } from "./runs-list.ts";
export { cantRunWords } from "./sandbox-cant-run/cant-run-words.ts";
export {
  EarlyPressLine,
  type EarlyPressLineProps,
} from "./sandbox-cant-run/early-press-line.tsx";
export {
  SandboxCantRunCallout,
  type SandboxCantRunCalloutProps,
} from "./sandbox-cant-run/sandbox-cant-run-callout.tsx";
export {
  type EarlyPress,
  type EarlyPressOptions,
  useEarlyPress,
} from "./sandbox-cant-run/use-early-press.tsx";
export {
  type CheckOutcome,
  type SandboxStart,
  useSandboxStart,
} from "./sandbox-cant-run/use-sandbox-start.ts";
// The Runs page's two columns, for the e2e page that photographs them (`runs.list-column`).
export { RunsAppView } from "./ui/runs-app-view.tsx";

/** One run as the Runs list reads it: its summary. */
export interface SourcedRun {
  readonly summary: RunSummary;
  /**
   * A test run's case, by its `name` in the test file; absent for a real run,
   * and while the run log doesn't record which case started it.
   */
  readonly testCase?: string;
}

/**
 * What `RunsSource.log` throws when it read the log up to a damaged line and
 * no further: the run page shows those events with a banner that names the
 * line (mc 15.2, "Damaged run log").
 */
export class DamagedRunLog extends Error {
  /** The 1-based line of the log file that can't be read. */
  readonly line: number;
  /** The events before it, oldest first. */
  readonly events: RunEvent[];

  constructor(line: number, events: RunEvent[]) {
    super(`Line ${line} of the run log is damaged.`);
    this.name = "DamagedRunLog";
    this.line = line;
    this.events = events;
  }
}

/** What a run's workflow says about it: its name, and the description of each step. */
export interface RunWorkflow {
  readonly name: string;
  /** The step's description as written in the workflow file; `undefined` when it has none. */
  readonly stepDescription: (stateId: string) => string | undefined;
  /** The ids of its final states, the endings it can reach; left out when not known. */
  readonly finalStates?: readonly string[];
  /**
   * The input field its start fills (`start.field`), such as `mail`; left out when it has no
   * start. The Inbox quotes that input above a wait step's draft (`inbox.wait-context`).
   */
  readonly startField?: string;
}

/** What the routine that started a run says about it: its name, and when it runs. */
export interface RunRoutine {
  readonly name: string;
  /**
   * Its schedule or interval in `halonic routines`' words, without the time
   * zone: "Weekdays at 08:00", "Every 2 hours (UTC)". `undefined` when the
   * routine no longer runs on a clock.
   */
  readonly schedule: string | undefined;
}

/** A workflow the empty lines name, to say how to start a run (HAL-10128, HAL-12371). */
export interface RunnableWorkflow {
  readonly hubId: string;
  readonly id: string;
  /** Its name as its file says: "Weekly report". */
  readonly name: string;
  /** The name `halonic run` takes: `weekly-report`, or `acme/weekly-report` when two hubs have it. */
  readonly command: string;
}

/** Where a model provider runs: on this computer, or elsewhere. */
export type ProviderKind = "local" | "cloud";

/** The runs of one open workspace, as the app provides them. */
export interface RunsSource {
  /** Every run, real and test, newest start first. */
  readonly list: () => Promise<SourcedRun[]>;
  /**
   * One run's whole log, oldest event first, the events `halonic runs show`
   * reads; empty when the run has no log. The run page reads it for Every step.
   * Throws {@link DamagedRunLog} when part of it can't be read.
   */
  readonly log: (runId: string) => Promise<RunEvent[]>;
  /** The run's workflow; `undefined` when it's no longer in the workspace. */
  readonly workflow: (hubId: string, workflowId: string) => RunWorkflow | undefined;
  /** An agent's name as its file says; `undefined` when the workspace has no such agent. */
  readonly agentName?: (agentId: string) => string | undefined;
  /** A hub's name as its file says; `undefined` when the workspace has no such hub. */
  readonly hubName?: (hubId: string) => string | undefined;
  /**
   * The routine with the key a run's `trigger.routineId` holds; `undefined`
   * when it's no longer in the workspace.
   */
  readonly routine: (key: string) => RunRoutine | undefined;
  /**
   * The workflows the workspace has, in the Workflows list's order. Empty when the workspace has
   * none. Rejects when the files can't be read.
   */
  readonly runnableWorkflows: () => Promise<readonly RunnableWorkflow[]>;
  /**
   * The workspace folder's absolute path, which the commands to copy name with `--dir` (D1,
   * HAL-12725); absent where the app gives none, and the commands then name no folder.
   */
  readonly folder?: string | undefined;
  /**
   * Whether the provider with this id runs on this computer (`local`) or reaches past it
   * (`cloud`), as its file says; the mock model counts as local. `undefined` when the workspace
   * has no such provider. The run page's banners read it to tell a local model from a cloud one.
   */
  readonly providerKind: (providerId: string) => ProviderKind | undefined;
  /**
   * Whether the provider with this id is the built-in test model (`type: mock`), as its file says,
   * whatever its id; `undefined` when the workspace has no such provider. The "Sample answers"
   * chip reads it through {@link runModelPath}; without it no run shows the chip.
   */
  readonly isTestModel?: (providerId: string) => boolean | undefined;
  /**
   * The provider's `name` as its file gives it, such as "OpenAI" or "LM Studio"; `undefined` when
   * the file names none or the workspace has no such provider. The run page's banners name a
   * provider by it, so they never write its id with a capital ("Openai").
   */
  readonly providerName?: (providerId: string) => string | undefined;
  /**
   * The model aliases a hub's runs can use, the workspace's provider files and their addresses,
   * as `@halonicjs/app/run-failure` reads a failed run's facts from them; `undefined` until the
   * workspace's files are read. The run page's banners name the key, alias and agent from them,
   * as the CLI's failure lines do (E4).
   */
  readonly models?: (hubId: string) => WorkspaceModels | undefined;
  /** The workspace's currency (`budget.currency`, EUR when it names none). */
  readonly currency: () => string;
  /** The workspace's monthly budget (`budget.monthly`); `undefined` when it sets none. */
  readonly monthlyBudget: () => number | undefined;
  /** Calls `listener` whenever a run starts, changes or ends; returns a function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * Whether the open folder is the Acme sample, which Home's Recent runs words differently. The app
 * provides it for each open folder; without it no workspace counts as the sample. The First Run
 * feature owns the same fact, but it builds on this one, so this is its own small key.
 */
export const SampleHintService: ServiceKey<{ isSample(): boolean }> = serviceKey<{
  isSample(): boolean;
}>("runs.sample-hint");

/** The open workspace's runs. The app provides it for each open workspace. */
export const RunsSourceService: ServiceKey<RunsSource> = serviceKey<RunsSource>("runs.source");

/**
 * What the shell's native question came to (see `InstructionTrustHostService`): `trusted` when the
 * person said yes and the instructions are saved, `declined` when they said no, `busy` while
 * another question is open, `unavailable` when nothing could be asked or saved.
 */
export type InstructionTrustAnswer = "trusted" | "declined" | "busy" | "unavailable";

/**
 * The way past a refused harness start: asks the person, in the shell's own dialog, whether to
 * trust one agent's instructions in the open workspace. The page only asks; the shell writes the
 * record when the person says yes. The app provides it only where the shell can ask: a served
 * page or a phone has none, and the run page then says to trust on the computer first.
 */
export interface InstructionTrustHost {
  /**
   * Asks about the instructions `pin` describes (the pin `run.failed` carried) for `agent` in
   * `hub`, the run's hub: two hubs may each have an agent of that id, and each has its own pin.
   * Never rejects: a failure is `unavailable`.
   */
  readonly trust: (
    hub: string,
    agent: string,
    pin: LoggedInstructionPin,
  ) => Promise<InstructionTrustAnswer>;
}

/** The open workspace's way to trust an agent's instructions. Absent where the shell can't ask. */
export const InstructionTrustHostService: ServiceKey<InstructionTrustHost> =
  serviceKey<InstructionTrustHost>("runs.instruction-trust-host");

/**
 * The way to start a run of a workflow, for **Run again** on the run page, and to cancel one. The
 * app provides it where it has an engine; a served page has none, and the page then shows no
 * **Run again**.
 */
export interface RunStartHost {
  /**
   * Starts a run of the workflow with `input` on what is saved in the workspace, and returns the
   * new run's id once it has started. Rejects with the reason it didn't start.
   */
  readonly startRun: (
    workflow: { readonly hubId: string; readonly workflowId: string },
    input: Record<string, unknown>,
  ) => Promise<{ readonly runId: string }>;
  /**
   * Opens the workspace's trust check, for a start refused because the workspace isn't trusted yet
   * (a `denied` refusal), and answers `"trusted"` once the person trusted it, `"declined"` on Not
   * now. Absent where there is no folder to trust, so the refusal has no **Review**.
   */
  readonly askTrust?: () => Promise<"trusted" | "declined">;
  /**
   * Calls `listener` whenever the workspace may run now, wherever the person trusted it (the
   * status bar's **Review**, too, not only the refusal's), and returns how to stop. Absent where
   * there is no folder to trust.
   */
  readonly onTrusted?: (listener: () => void) => () => void;
  /**
   * Cancels a run that is going or waiting for a person: it ends as cancelled, with its child runs,
   * and its record stays. Resolves once it has ended; rejects with the reason it couldn't. Absent
   * where the engine can't cancel a run.
   */
  readonly cancelRun?: (runId: string) => Promise<void>;
}

/** The open workspace's way to start a run. Absent where there is no engine to start it. */
export const RunStartHostService: ServiceKey<RunStartHost> =
  serviceKey<RunStartHost>("runs.start-host");

/**
 * **Save…** for a file a run created, on the run page's Items line (HAL-17832). The app provides it
 * where the shell has a save dialog; a served page or a phone has none, and the files then have no
 * **Save…**.
 */
export interface RunFileSaveHost {
  /**
   * Saves the file run `runId` created as `hash` (its `artifact.created` event's) where the person
   * picks in the shell's own save dialog: `saved` once written, `cancelled` when they closed the
   * dialog. Rejects when the file couldn't be saved.
   */
  readonly save: (runId: string, hash: string) => Promise<"saved" | "cancelled">;
}

/** The open workspace's way to save a run's file. Absent where the shell has no save dialog. */
export const RunFileSaveService: ServiceKey<RunFileSaveHost> =
  serviceKey<RunFileSaveHost>("runs.file-save");

/**
 * Whether the open workspace keeps versions, for the run page's Ran on row: a workspace with no
 * version history leaves it out rather than say "Version not recorded." on every run (HAL-12727).
 */
export interface VersionHistoryHost {
  /** Whether the workspace has at least one version. Rejects when its history can't be read. */
  readonly hasVersions: () => Promise<boolean>;
}

/**
 * The files the open workspace's runs saved, read by the `hash` their `artifact.created` names
 * (HAL-17831): the bytes, or `null` when the workspace no longer has them. Only reads.
 */
export interface RunFiles {
  readonly read: (hash: string) => Promise<Uint8Array | null>;
}

/** The open workspace's saved run files. Absent where the app can't read them; Items then has no **Open**. */
export const RunFilesService: ServiceKey<RunFiles> = serviceKey<RunFiles>("runs.files");

/** The open workspace's version history. Absent where the app can't read it; Ran on then shows. */
export const VersionHistoryHostService: ServiceKey<VersionHistoryHost> =
  serviceKey<VersionHistoryHost>("runs.version-history-host");

/** A Runs app row as the background service's run notifications read it. */
export { notifiableRun } from "./notify/notifiable-run.ts";
/**
 * The switches under Settings › Notifications › Runs: Settings saves them, the background
 * service's run notifications read them.
 */
export { RunNoticeClicksService } from "./notify/run-notice-open.ts";
export { runNotificationSettingWords } from "./notify/run-notices.ts";
export {
  runNotificationPrefs,
  runNotificationSettingsOf,
} from "./notify/run-notification-prefs.ts";
