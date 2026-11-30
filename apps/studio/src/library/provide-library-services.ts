import {
  AgentHostPluginList,
  AgentHostToolApprovalStore,
  type AgentHostTransport,
} from "@halonicjs/adapter-agent-host-client";
import {
  TauriDefinitionStore,
  type TauriFileShell,
  TauriFolderReader,
  type TauriShell,
  webCryptoDigest,
} from "@halonicjs/adapter-fs-tauri";
import type { ServiceRegistry } from "@halonicjs/app";
import { workspaceSecretWriter } from "@halonicjs/ports";
import { systemClock } from "@halonicjs/std";
import type { GoogleSetupAccounts } from "@halonicjs/studio-feature-google-setup/api";
import {
  ConnectorSecretsService,
  ConnectorStatusHostService,
  ListedToolsHostService,
  PluginCountHostService,
  type RefusalsFeed,
} from "@halonicjs/studio-feature-library/api";
import { secretsKey, shellKeychain, tokenStoreKey } from "@halonicjs/studio-services";
import { engineRequestLogs } from "../assistant/chat-request-log.ts";
import { agentHostToolLister, noHttpInStudio } from "../connect/agent-host-tool-lister.ts";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { hostWaitingOf } from "./host-waiting.ts";
import { WorkspaceConnectorStatus } from "./workspace-connector-status.ts";
import { WorkspaceListedTools } from "./workspace-listed-tools.ts";

/** What the Library's connector review needs from the open folder and the shell. */
export interface LibraryServiceParts {
  readonly ipc: TauriShell;
  readonly files: TauriFileShell;
  readonly transport: AgentHostTransport | undefined;
  readonly trust: WorkspaceTrust;
  /** Opens the window's trust check, for a connector page's **Review**, and says how the person answered. */
  readonly askTrust: () => Promise<"trusted" | "declined">;
  readonly location: string;
  /** What the folder's engine refused and left waiting, which its chats and runs record. */
  readonly refusals: RefusalsFeed;
  /** The workspace's Google accounts, which the status of a Google connector is read from. */
  readonly google: Pick<GoogleSetupAccounts, "list" | "subscribe">;
  /** Calls the listener whenever the window comes to the front; returns a function that stops it. */
  readonly onFocus: (listener: () => void) => () => void;
}

/**
 * Gives the Library the workspace's connectors and what the engine refused from them
 * (`studio.workspace-connector-status`), and the review and approval of their listed tools
 * (`studio.workspace-listed-tools`). Without an agent host nothing can start a connector, so
 * the review is not provided and the Library shows none. A connector's secrets are set in the
 * keychain the review reads them from, through `workspaceSecretWriter`, so a connector can't name
 * Halonic's own secrets or a plugin's (`library.connector-secrets`, HAL-14995).
 */
export function provideLibraryServices(
  services: ServiceRegistry,
  parts: LibraryServiceParts,
): void {
  const approvals =
    parts.transport === undefined ? undefined : new AgentHostToolApprovalStore(parts.transport);
  services.provide(
    ConnectorStatusHostService,
    new WorkspaceConnectorStatus({
      definitions: new TauriDefinitionStore(parts.files, parts.location),
      refusals: parts.refusals,
      google: parts.google,
      folder: parts.location,
      onFocus: parts.onFocus,
      onWatchError: (error) => console.error(error),
      requestLogs:
        parts.transport === undefined
          ? undefined
          : engineRequestLogs(parts.transport, parts.location),
      hostWaiting: approvals === undefined ? undefined : hostWaitingOf(approvals, parts.location),
    }),
  );
  if (parts.transport === undefined || approvals === undefined) return;
  const pluginList = new AgentHostPluginList(parts.transport);
  services.provide(PluginCountHostService, {
    count: async () => {
      const plugins = await pluginList.list();
      return {
        total: plugins.length,
        notTrusted: plugins.filter((plugin) => !plugin.trusted).length,
      };
    },
  });
  services.provide(ConnectorSecretsService, workspaceSecretWriter(shellKeychain(parts.ipc)));
  services.provide(
    ListedToolsHostService,
    new WorkspaceListedTools({
      definitions: new TauriDefinitionStore(parts.files, parts.location),
      folder: new TauriFolderReader(parts.ipc, parts.location),
      trust: parts.trust,
      approvals,
      digest: webCryptoDigest,
      clock: systemClock,
      secrets: services.get(secretsKey),
      tokens: services.get(tokenStoreKey),
      http: noHttpInStudio,
      listTools: agentHostToolLister(parts.transport),
      onApproved: parts.refusals.dropWaiting,
      askTrust: parts.askTrust,
    }),
  );
}
