import { ServiceRegistry } from "@halonicjs/app";
import {
  type FilesHost,
  FilesHostService,
  fileItem,
  followFilesHost,
} from "@halonicjs/studio-feature-files/api";
import {
  FirstRunDeviceService,
  SampleWorkspaceService,
} from "@halonicjs/studio-feature-first-run/api";
import { PluginsHostService } from "@halonicjs/studio-feature-plugins/api";
import { SampleHintService } from "@halonicjs/studio-feature-runs/api";
import type { DisplaySettings } from "@halonicjs/studio-feature-settings";
import {
  DisplaySettingsService,
  HostSettingsService,
  RestartRunsService,
  UpdaterService,
} from "@halonicjs/studio-feature-settings/api";
import {
  folderName,
  type OpenedWorkspace,
  type RecentStorage,
  RecentWorkspaces,
} from "@halonicjs/studio-feature-workspace";
import {
  TrustedSourcesService,
  WorkspacePageService,
} from "@halonicjs/studio-feature-workspace/api";
import {
  providePagePreferences,
  provideShellHostSettings,
  provideShellSecrets,
  ShellNotifier,
  type TauriCallbacks,
  type TauriIpc,
  TauriUpdater,
  tauriAgentHostTransport,
  tauriChannelIpc,
} from "@halonicjs/studio-services";
import {
  itemLocationKey,
  placeNames,
  type Shell,
  StudioWorkspace,
  windowRoutes,
} from "@halonicjs/studio-shell";
import type { GitAnswer } from "../changes/workspace-changes.ts";
import { showEngineLockLost } from "../engine/engine-lock-lost-toast.ts";
import { openShellEngine } from "../engine/remote-engine.ts";
import { provideFeedbackSettings } from "../feedback/provide-feedback-settings.ts";
import { provideAgentNotifier } from "../inbox/provide-agent-notifier.ts";
import { provideApprovalKey } from "../inbox/provide-approval-key.ts";
import { provideAskKeysSettings } from "../quick-ask/provide-ask-keys-settings.ts";
import { provideKeepAwake, provideRemoteControl } from "../remote/provide-remote.ts";
import { provideRunNotifications } from "../runs/run-notifications-watch.ts";
import { provideAssistant } from "./assistant-workspace.ts";
import { folderPathsOf } from "./code-folder-inside.ts";
import type { DeviceMemory } from "./device-memory.ts";
import { firstRunDeviceOf } from "./first-run-device.ts";
import { folderFactsOf } from "./folder-facts.ts";
import { folderItemsOf, folderLayoutAt } from "./folder-items.ts";
import { unfencedRunsOf } from "./integration-runs-status.ts";
import { provideLoginItem } from "./login-item.ts";
import { openFolderScope, savingOf } from "./open-folder-scope.ts";
import { openTrustsOf, shellFiles, workspaceTrustOf } from "./open-trusts.ts";
import { frontOf } from "./page-window.ts";
import { provideAgentSandbox } from "./provide-agent-sandbox.ts";
import { provideFolderServices } from "./provide-folder-services.ts";
import { restartRunsOfWindow } from "./restart-runs.ts";
import { sampleWorkspaceOf, withFolderItems } from "./sample-workspace.ts";
import { demoModelWatch } from "./test-model-watch.ts";
import { desktopTrustedSources } from "./trusted-sources.ts";
import { hostSettingsOf } from "./window-host-settings.ts";
import { windowLabelOf } from "./window-label.ts";
import { WorkspaceTrustView } from "./workspace-trust-control.ts";

/** Runs git in the folder through the shell; none outside the shell. */
function gitOf(
  ipc: TauriIpc | undefined,
  location: string,
): ((args: readonly string[]) => Promise<GitAnswer>) | undefined {
  if (ipc === undefined) return undefined;
  return async (args) =>
    (await ipc.invoke("git", { root: location, args: [...args] })) as GitAnswer;
}

/** Recent on a page without storage: nothing is remembered. */
export const noStorage: RecentStorage = {
  getItem: () => null,
  setItem: () => {},
};

/**
 * Opens the workspace in a folder with a scope of its own (`openWorkspace`): the folder's files
 * through the shell's file commands, the assistant's changes to review kept in the profile, and
 * the workspace's save, undo and redo. The OS keychain becomes its secrets and tokens before any
 * feature's services are built, so no token lands in the data folder (threat model 4.4,
 * HAL-2952), and the profile's `settings/host.json` its host settings (HAL-6261). In the shell,
 * its runs are the run logs in the folder's run folder, the ones the CLI writes
 * (`studio.workspace-runs`). Its display settings are the window's `display`, the same for every
 * folder open in it. In the shell, it is checked for trust before it opens, as the CLI checks it
 * (`studio.workspace-trust`): its name is the one in `workspace.yaml`, else the folder's, and the
 * assistant may write more than Halonic items only once a person has trusted what the folder
 * holds. Its host settings are the window's, loaded once (`settings.ai-agent-prefs`). It shows
 * before the shell's background engine answers: the workspace's `engineStarting` says so until
 * then, and runs wait for it (`studio.open-folder-before-engine`). Outside the
 * shell there are no files to open, so the scope has only the services above.
 */
export async function openFolder(
  shell: Shell,
  window: object,
  location: string,
  display: DisplaySettings,
  device: DeviceMemory = { recent: new RecentWorkspaces(noStorage), storage: noStorage },
): Promise<OpenedWorkspace> {
  const ipc = tauriChannelIpc(window);
  const files = ipc === undefined ? undefined : shellFiles(ipc);
  const trust = ipc === undefined ? undefined : workspaceTrustOf(ipc, location);
  await trust?.refresh();
  const open = openTrustsOf(shell);
  if (trust !== undefined) open.add(trust);
  const name = trust?.name ?? folderName(location);
  // Read once, so the review gate, the Build chat's tools and New place items alike
  // (`studio.new-in-code-folder`).
  const layout = files === undefined ? "workspace-project" : await folderLayoutAt(files, location);
  const scope =
    files === undefined || trust === undefined
      ? undefined
      : openFolderScope(files, location, trust, layout);
  const services = scope?.services ?? new ServiceRegistry();
  // The plugins are provided with the folder's services, below.
  const plugins = () =>
    services.has(PluginsHostService) ? services.get(PluginsHostService).feed : undefined;
  const trustView =
    trust === undefined
      ? undefined
      : new WorkspaceTrustView(trust, location, unfencedRunsOf(window), plugins);
  services.provide(DisplaySettingsService, display);
  services.provide(WorkspacePageService, { name, trust: trustView });
  const sample = sampleWorkspaceOf(
    location,
    device.recent,
    device.storage,
    device.startOwnWorkspace,
  );
  const items = folderItemsOf(files, location);
  services.provide(SampleWorkspaceService, withFolderItems(sample, items));
  services.provide(FirstRunDeviceService, firstRunDeviceOf(location, device));
  services.provide(SampleHintService, sample);
  services.provide(TrustedSourcesService, desktopTrustedSources(window, open));
  provideShellSecrets(services, window);
  provideShellHostSettings(services, window);
  providePagePreferences(services, window);
  services.provide(HostSettingsService, await hostSettingsOf(services, window));
  const platform = device.platform ?? "linux";
  await provideAgentSandbox(services, window, ipc, platform);
  provideRemoteControl(services, tauriAgentHostTransport(window));
  provideKeepAwake(services, ipc, windowLabelOf(window));
  provideFeedbackSettings(services, ipc, windowLabelOf(window), platform, device.feedback);
  provideAskKeysSettings(services, ipc, windowLabelOf(window), platform);
  if (ipc !== undefined) {
    services.provide(UpdaterService, updaterOf(ipc));
    services.provide(RestartRunsService, restartRunsOfWindow(services));
    provideLoginItem(services, ipc, device.platform ?? "linux");
  }
  const assistant = provideAssistant(services, files, location, name, scope);
  let backgroundEngine: ReturnType<typeof openShellEngine> | undefined;
  if (ipc !== undefined && files !== undefined && trust !== undefined && scope !== undefined) {
    // Not waited for: the workspace shows from its files, and only what runs waits for the engine.
    backgroundEngine = openShellEngine(ipc, location);
    provideFolderServices(services, {
      ipc,
      files,
      window,
      trust,
      askTrust: () => trustView?.asks.ask() ?? Promise.resolve("declined"),
      location,
      platform,
      name,
      scope,
      backgroundEngine,
      engineConnection: shell.engine,
      layout,
      // Run waits through the workspace's own save, which is made below, once the workspace is.
      settle: async () => {
        if (!((await saving?.saveNow()) ?? true))
          throw new Error("The workspace is still unsaved.");
      },
      onEngineLockLost: (kind) =>
        showEngineLockLost({
          toasts: shell.toasts,
          name,
          kind,
          openRuns: () => workspace.tabs.openHere({ key: "runs", title: placeNames.runs.label }),
        }),
    });
    // A failed run, or one the person started, shows a desktop notification (HAL-18845).
    const reportNotifications = (error: unknown) => console.error("A run notification", error);
    provideRunNotifications(services, {
      notifier: new ShellNotifier(ipc, reportNotifications),
      // Does nothing on purpose: Runs' notice host opens the run, or the Failed group, from the
      // click's kind (`runs.run-notification-open`). Don't wire it again: two openers race, and
      // the Runs list would cover the run's page.
      open: () => undefined,
      onError: reportNotifications,
      trust,
    });
    // A new card, question or finished work of an agent shows one too (HAL-17919).
    provideAgentNotifier(
      services,
      new ShellNotifier(ipc, (error) => console.error("An agent notification", error)),
    );
    // The Inbox names the OS's password store and offers Show folder for the approval key (HAL-22639).
    provideApprovalKey(services, ipc, platform);
  }
  shell.services.instantiate(services);
  const testModel = demoModelWatch(services, () => device.recent.isSample(location));
  const workspace = new StudioWorkspace({
    toasts: shell.toasts,
    services,
    name,
    routes: windowRoutes(shell.contributions),
    engineReady: backgroundEngine,
    folderFacts: folderFactsOf(
      services,
      folderPathsOf(files, location, scope?.events, gitOf(ipc, location)),
      (listener) => frontOf(window, listener),
      items,
    ),
  });
  const outside = showFilesOutside(services, shell.toasts, workspace);
  const saving = scope === undefined ? undefined : savingOf(scope, workspace, name, outside.onHeld);
  return {
    name,
    workspace,
    saving,
    trust: trustView,
    testModel,
    dispose: () => {
      if (trust !== undefined) open.delete(trust);
      testModel?.dispose();
      outside.stop();
      assistant?.dispose();
      return scope === undefined ? services.dispose() : scope.close();
    },
  };
}

/**
 * Shows what happens to the workspace's files outside Halonic, as toasts and in the save note, and
 * gives the save the way to tell the Files host about a file it held. Both do nothing without a Files host.
 */
function showFilesOutside(
  services: ServiceRegistry,
  toasts: Shell["toasts"],
  workspace: StudioWorkspace,
): { onHeld: (held: Parameters<FilesHost["noteHeld"]>[0]) => void; stop: () => void } {
  if (!services.has(FilesHostService)) return { onHeld: () => undefined, stop: () => undefined };
  const host = services.get(FilesHostService);
  const stop = followFilesHost({
    host,
    toasts,
    saving: workspace.saving,
    open: (path) =>
      workspace.tabs.openHere({
        key: itemLocationKey(fileItem(path)),
        title: path.slice(path.lastIndexOf("/") + 1),
      }),
  });
  return { onHeld: (held) => host.noteHeld(held), stop };
}

/**
 * The page's one updater: the shell keeps each watch channel until the page reloads, so every
 * workspace the window opens shares this one instead of opening its own.
 */
const updaters = new WeakMap<object, TauriUpdater>();

function updaterOf(ipc: TauriIpc & TauriCallbacks): TauriUpdater {
  const known = updaters.get(ipc);
  if (known !== undefined) return known;
  const updater = new TauriUpdater(ipc);
  updaters.set(ipc, updater);
  return updater;
}
