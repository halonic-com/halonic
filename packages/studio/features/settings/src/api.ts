/**
 * The services and types other features may use. Features import each
 * other only through this file.
 */
import type { HostSettings, RunnerUnfencedReason } from "@halonicjs/app";
import type { UpdaterHost } from "@halonicjs/studio-services";
import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";
import type {
  SandboxCheckFacts,
  SandboxDownload,
  SandboxOutcome,
  SandboxRemoved,
} from "./agent-sandbox/sandbox-state.ts";
import type { AssistantProvider } from "./assistant/assistant-providers.ts";
import type { DisplaySettings } from "./display-settings.ts";
import type { LoginItemHost } from "./startup/login-item-host.ts";
import type { RestartRunsHost } from "./updater/restart-runs.ts";

/**
 * The settings kept where Halonic runs, for every workspace on that computer: the Assistant's and
 * the sandbox default. The app makes one `HostSettings` over the profile's store, loads it, and
 * gives it to every workspace (`settings.ai-agent-prefs`).
 */
export const HostSettingsService: ServiceKey<HostSettings> =
  serviceKey<HostSettings>("settings.host");

export type { DisplayPref } from "./display-prefs.ts";
export { DisplaySettings, type SaveOutcome } from "./display-settings.ts";
export { showUnfinishedSettings } from "./unfinished.ts";

/**
 * The window's display settings: Appearance, Formats and Developer. The app makes one
 * `DisplaySettings` per window and gives that same one to every workspace, so a change in Settings
 * reaches the whole window at once.
 */
export const DisplaySettingsService: ServiceKey<DisplaySettings> =
  serviceKey<DisplaySettings>("settings.display");

export type {
  SandboxCheckFacts,
  SandboxDownload,
  SandboxOutcome,
  SandboxRemoved,
} from "./agent-sandbox/sandbox-state.ts";

/**
 * What the shell read when it started the sandbox: whether its own security updates are late (W2
 * of HAL-5407; `last` is an ISO time or null), and whether its WSL distro is the person's default
 * (W6, HAL-12445). Absent `isDefaultDistro` is false.
 */
export interface SecurityUpdatesFacts {
  readonly overdue: boolean;
  readonly last: string | null;
  readonly isDefaultDistro?: boolean;
}

/**
 * How the sandbox's last runtime update ended (HAL-20594): `waiting` when it couldn't update, so
 * the section shows "Sandbox update waiting" with **Retry**, and `hostStopped` when the sandbox's
 * runtime is too old to start on, so agents can't run until it updates.
 */
export interface RuntimeUpdateFacts {
  readonly waiting: boolean;
  readonly hostStopped: boolean;
}

/** What the person chose for the sandbox's files before it is removed (HAL-10974). There is no default. */
export type WslRemoveRequest =
  | { readonly choice: "export-then-remove"; readonly file: string }
  | { readonly choice: "remove-only" };

/**
 * How removing the WSL setup ended, as the host says it. After `export-failed` nothing was
 * removed; `exportedTo` is where the backup went.
 */
export type WslRemoveResult =
  | { readonly outcome: "kept" }
  | { readonly outcome: "removed"; readonly exportedTo?: string | undefined }
  | {
      readonly outcome: "refused";
      readonly reason: "distro-not-ours" | "distro-missing" | "bad-export-file";
    }
  | {
      readonly outcome: "failed";
      readonly reason: "export-failed" | "unregister-failed";
      readonly detail: string;
    };

/**
 * What Settings › Agent sandbox needs of the agent host. The app gives it where a host runs (the
 * desktop app); without it the section reads Not available. Nothing here starts by itself: the
 * section calls `setUp` and `remove` only when the person presses the button (`settings.agent-sandbox-section`).
 */
export interface AgentSandboxHost {
  /** False on a build without the sandbox (D44 c). */
  readonly available: boolean;
  /** The host's check, in the section's words. `checkedAt` is an ISO time. */
  check(): Promise<SandboxCheckFacts>;
  /**
   * Whether the sandbox's security updates are overdue, or null for a sandbox without its own
   * updates. Absent on a host that can't say. Never blocks a run.
   */
  securityUpdates?(): Promise<SecurityUpdatesFacts | null>;
  /**
   * Whether the sandbox's runtime update waits, as the last start of the sandbox left it, or null
   * when there is nothing to update (the native sandbox, or no start yet). It starts nothing. Absent
   * on a host without a runtime to update.
   */
  runtimeUpdate?(): Promise<RuntimeUpdateFacts | null>;
  /** Runs the runtime's update again, on a press of **Retry**, and says how it ended. */
  retryRuntimeUpdate?(): Promise<RuntimeUpdateFacts | null>;
  /** Which command runs in the host now, if any: a setup or removal that began before Settings opened. */
  running(): Promise<"setup" | "remove" | null>;
  /**
   * Runs the one-time setup, or the repair, until the host says how it ended: `null` when it
   * worked (the caller then checks), else why it didn't. Joins a setup that already runs. The
   * command itself isn't stopped when `signal` aborts: the host stops following it. A setup that
   * downloads the sandbox first tells `onDownload` how far it has got (HAL-20593).
   */
  setUp(options?: {
    readonly signal?: AbortSignal;
    readonly onDownload?: (download: SandboxDownload) => void;
  }): Promise<SandboxOutcome | null>;
  /**
   * True when the setup downloads the sandbox first, as the WSL setup does (HAL-20593), so it
   * needs an internet connection. Absent reads as false: the native sandbox needs none.
   */
  readonly setupDownloads?: boolean;
  /**
   * Runs the removal until it ends, with the same answer as `setUp`, or {@link SandboxRemoved}
   * when it worked but kept some access until Halonic next starts.
   */
  remove(options?: {
    readonly signal?: AbortSignal;
  }): Promise<SandboxOutcome | SandboxRemoved | null>;
  /**
   * Follows a command that already runs, as `running()` said, until it ends, with the same
   * answer as `setUp`, or `undefined` when `signal` aborts first. Reads only: it never starts
   * a command, so opening Settings can't (`settings.agent-sandbox-state`).
   */
  follow(
    verb: "setup" | "remove",
    options?: { readonly signal?: AbortSignal },
  ): Promise<SandboxOutcome | SandboxRemoved | null | undefined>;
  /**
   * Removes the WSL setup after the person's choice about its files. Present only on a host that
   * can do it while the WSL sandbox is not the one in use; the section then offers **Remove
   * sandbox setup**. Resolves when the host says how it ended; the command isn't stopped when
   * `signal` aborts.
   */
  removeWslSetup?(
    request: WslRemoveRequest,
    options?: { readonly signal?: AbortSignal },
  ): Promise<WslRemoveResult>;
  /**
   * Asks for the backup file with the system's save dialog; `null` when the person closes it.
   * Without it the backup choice isn't offered.
   */
  chooseBackupFile?(suggestedName: string): Promise<string | null>;
  /** Shows a saved backup in the system's file manager. */
  showInFolder?(path: string): Promise<void>;
  /**
   * Whether this Studio can itself start an agent set to On this computer outside its sandbox.
   * Absent reads as can't. While it can't, **New agents run** says that `halonic serve` can
   * (HAL-13194).
   */
  readonly studioStartsUnfenced?: boolean;
  /**
   * Calls `listener` when `studioStartsUnfenced` changes, as the host's answer comes in after the
   * section has drawn (HAL-19614); returns the way to stop. Without it the value is read as drawn.
   */
  subscribeStudioStartsUnfenced?(listener: () => void): () => void;
}

/** The agent sandbox the host runs, when the app has one. */
export const AgentSandboxService: ServiceKey<AgentSandboxHost> =
  serviceKey<AgentSandboxHost>("settings.agent-sandbox");

/**
 * The host's yes to run plugin and integration code without the sandbox, as Settings › Agent
 * sandbox shows it, gives it and takes it back (R16, HAL-3384). `status` is the engine's
 * `UnfencedRunDecision` as codes; only `allowed` carries the saved yes.
 */
export interface UnfencedYesHost {
  /** What a plugin start would decide now. It throws when the host can't say. */
  status(): Promise<
    | { readonly run: "allowed"; readonly reason: string; readonly allowedAt: string }
    | { readonly run: "fenced" | "needs-yes" | "stopped"; readonly reason?: string }
  >;
  /**
   * Saves the person's yes for `reason`, the reason **Allow…** showed: the same yes a plugin's
   * Review gives. It answers `null` when the reason changed since, or a Take back is under way, and
   * nothing was saved; it throws when the host refuses for another reason.
   */
  allow(
    reason: RunnerUnfencedReason,
  ): Promise<{ readonly reason: string; readonly allowedAt: string } | null>;
  /** Removes the saved yes and stops every plugin running without the sandbox before it answers. */
  takeBack(): Promise<void>;
}

/**
 * The window's yes to run without the sandbox: the same one the plugin trust check saves through,
 * so a Take back here and a yes there never cross. Only the desktop app gives it.
 */
export const UnfencedYesService: ServiceKey<UnfencedYesHost> =
  serviceKey<UnfencedYesHost>("settings.unfenced-yes");

/** What Settings › Assistant needs to know of the workspace open in the window. */
export interface AssistantWorkspaceFacts {
  /** The workspace's name, as its heading says it. */
  readonly name: string;
  /** True while the workspace has `privacy.localOnly` on. */
  readonly localOnly: boolean;
  /** The model alias the workspace sets for its own assistant chats, or `null` when it sets none. */
  readonly sessionModel: string | null;
  /** Whether a provider of this workspace uses the secret name. */
  usesSecret(secretName: string): boolean;
}

/**
 * The open workspace, for the Assistant's key line, its local-only warning and its "sets its own"
 * line. The app gives it where a window has workspaces. Reads and links only: Settings never saves
 * a key or changes a workspace (HAL-119: keys are entered on the provider page).
 */
export interface AssistantWorkspace {
  /** The open workspace, or `null` with none open. The same object until something in it changes. */
  current(): AssistantWorkspaceFacts | null;
  /** Calls `listener` when `current()` changes. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Whether a key is stored under the secret name, as the workspace's secret store knows it. */
  keyStored(secretName: string): Promise<boolean>;
}

/**
 * Where the Assistant's links lead. Each runs after Settings has closed. The window gives them to
 * Settings, so the app's workspace service stays free of the window.
 */
export interface AssistantNavigation {
  /** Opens the page of the provider that uses the secret name, at its key block. */
  openProviderPage(secretName: string): void;
  /** Starts Add provider on the workspace page with the type and the secret name filled in. */
  addProvider(provider: Exclude<AssistantProvider, "not-set-up">, secretName: string): void;
  /** Opens the workspace page at Session AI. */
  openSessionAi(): void;
}

/** The open workspace, when the window has one to tell the Assistant about. */
export const AssistantWorkspaceService: ServiceKey<AssistantWorkspace> =
  serviceKey<AssistantWorkspace>("settings.assistant-workspace");

export type { UpdaterHost } from "@halonicjs/studio-services";
/**
 * The Settings › Assistant settings, for the Assistant feature to read from
 * {@link HostSettingsService}: its provider, model, model call limit and the rest. Only Settings
 * changes them.
 */
export {
  assistantPrefs,
  type ReasoningEffort,
  turnLimitRange,
} from "./assistant/assistant-prefs.ts";
export type { AssistantProvider } from "./assistant/assistant-providers.ts";
/**
 * Settings › Your server, for the Inbox to read from {@link HostSettingsService} when it offers
 * "Run with Claude": the host, the user and the port. Only Settings changes them.
 */
export { serverSessionPrefs } from "./server-session/server-session-prefs.ts";
export type {
  CheckFailure,
  DownloadFailure,
  JustUpdated,
  ManagedUpdates,
  UpdateState,
  UpdateStatus,
} from "./updater/updater-status.ts";

/** The version of Halonic that serves this window, for About where no updater runs (served Studio). */
export const HalonicVersionService: ServiceKey<string> = serviceKey<string>("settings.version");

/** The updater the desktop app runs. Without it, About Halonic shows its version and the view-only line. */
export const UpdaterService: ServiceKey<UpdaterHost> = serviceKey<UpdaterHost>("settings.updater");

export type { RestartRuns, RestartRunsHost } from "./updater/restart-runs.ts";

/**
 * Which runs a restart would end, so the restart dialog can name them. The app provides it where
 * Halonic runs as the desktop app; Restart to update asks it before it stops anything.
 */
export const RestartRunsService: ServiceKey<RestartRunsHost> =
  serviceKey<RestartRunsHost>("settings.restart-runs");

export type {
  LoginItemAnswer,
  LoginItemHost,
  LoginItemRefusal,
} from "./startup/login-item-host.ts";

/**
 * Halonic's login item, for Settings › Startup's "Start Halonic when I log in". Only the desktop
 * app gives it; without it the section doesn't show (`settings.startup-section`).
 */
export const LoginItemService: ServiceKey<LoginItemHost> =
  serviceKey<LoginItemHost>("settings.login-item");

export { BrowserDisplayPrefs } from "./browser-display-prefs.ts";
export type { SandboxChoiceHost } from "./sandbox-choice/sandbox-choice-host.ts";
export {
  SandboxChoiceHostService,
  SandboxChoicePlatformService,
} from "./sandbox-choice/sandbox-choice-host.ts";
export type { SandboxCard, SandboxChoiceView } from "./sandbox-choice/sandbox-choice-view.ts";
export { sandboxChoiceView } from "./sandbox-choice/sandbox-choice-view.ts";
export type {
  SandboxBadge,
  SandboxStatusAction,
  SandboxStatusInput,
  SandboxStatusRow,
  SandboxStatusView,
} from "./sandbox-choice/sandbox-status-view.ts";
export { sandboxStatusView } from "./sandbox-choice/sandbox-status-view.ts";
export type {
  SandboxChoiceFlowProps,
  SandboxChoiceScreen,
} from "./sandbox-choice/ui/sandbox-choice-flow.tsx";
export { SandboxChoiceFlow } from "./sandbox-choice/ui/sandbox-choice-flow.tsx";
export type {
  SandboxCantSetUpReason,
  SandboxCheckResult,
  SandboxSetupFlowProps,
  SandboxSetupState,
  SandboxStepStatus,
} from "./sandbox-choice/ui/sandbox-setup-flow.tsx";
export { SandboxSetupFlow } from "./sandbox-choice/ui/sandbox-setup-flow.tsx";

/**
 * Load the Settings › Agent sandbox and Formats views, for the CI screenshots
 * (`docs/guides/e2e-screenshots.md`), which draw them with made-up data. The app never calls them:
 * the feature registers the sections itself.
 */
export const loadAgentSandboxSection = () => import("./agent-sandbox/agent-sandbox-section.tsx");
export const loadFormatsSection = () => import("./formats/formats-section.tsx");

/**
 * Load the title bar's **Update** button and its dialog, for the CI screenshots, which draw them
 * over a made-up updater. The app never calls it: the feature registers the button itself.
 */
export const loadUpdateButton = () => import("./updater/update-button.tsx");
