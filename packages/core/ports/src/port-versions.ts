import { actionRecordsVersion } from "./action-records.ts";
import { actionSenderVersion } from "./action-sender.ts";
import { agentMessagingVersion } from "./agent-messaging.ts";
import { agentPlacementStoreVersion } from "./agent-placement-store.ts";
import { approvalsVersion } from "./approvals.ts";
import { blobStoreVersion } from "./blob-store.ts";
import { chatSessionsVersion } from "./chat-sessions.ts";
import { clockVersion } from "./clock.ts";
import { connectionSettingsStoreVersion } from "./connection-settings-store.ts";
import { connectorClientVersion } from "./connector-client.ts";
import { coordinationVersion } from "./coordination.ts";
import { definitionStoreVersion } from "./definition-store.ts";
import { deployTargetVersion } from "./deploy-target.ts";
import { digestVersion } from "./digest.ts";
import { folderReaderVersion } from "./folder-reader.ts";
import { harnessVersion } from "./harness.ts";
import { harnessBridgeServerVersion } from "./harness-bridge-server.ts";
import { hostSettingsStoreVersion } from "./host-settings-store.ts";
import { httpClientVersion } from "./http-client.ts";
import { idGeneratorVersion } from "./id-generator.ts";
import { instructionTrustStoreVersion } from "./instruction-trust-store.ts";
import { integrationVersion } from "./integration.ts";
import { knowledgeProviderVersion } from "./knowledge-provider.ts";
import { llmCacheVersion } from "./llm-cache.ts";
import { llmProviderVersion } from "./llm-provider.ts";
import { messageReactionsVersion } from "./message-reactions.ts";
import { messagingSyncVersion } from "./messaging-sync.ts";
import { passwordHasherVersion } from "./password-hasher.ts";
import { pluginFolderWriterVersion } from "./plugin-folder-writer.ts";
import { programProbeVersion } from "./program-probe.ts";
import { recordStoreVersion } from "./record-store.ts";
import { remoteControlVersion } from "./remote-control.ts";
import { resourceProbeVersion } from "./resource-probe.ts";
import { runExecutorVersion } from "./run-executor.ts";
import { runStoreVersion } from "./run-store.ts";
import { sandboxVersion } from "./sandbox.ts";
import { sandboxSettingStoreVersion } from "./sandbox-setting-store.ts";
import { schedulerVersion } from "./scheduler.ts";
import { secretsVersion } from "./secrets.ts";
import { serviceSignInVersion } from "./service-sign-in.ts";
import { teamRunControlVersion } from "./team-run-control.ts";
import { teamStatusVersion } from "./team-status.ts";
import { tokenStoreVersion } from "./token-store.ts";
import { toolApprovalStoreVersion } from "./tool-approval-store.ts";
import { toolScriptHostVersion } from "./tool-script-host.ts";
import { toolScriptIsolateVersion } from "./tool-script-isolate.ts";
import { trustStoreVersion } from "./trust-store.ts";
import { tunnelProviderVersion } from "./tunnel-provider.ts";
import { tunnelResolverVersion } from "./tunnel-resolver.ts";
import { unfencedRunConsentStoreVersion } from "./unfenced-run-consent-store.ts";
import { vcsVersion } from "./vcs.ts";

/**
 * Every port and its current version, by port name. Adapters and contract
 * suites can record which version they were written against; the README
 * table is checked against this list.
 *
 * @example
 * if (portVersions.RunStore !== 1) throw new Error("this adapter implements RunStore 1");
 */
export const portVersions = {
  ActionRecords: actionRecordsVersion,
  ActionSender: actionSenderVersion,
  AgentMessaging: agentMessagingVersion,
  AgentPlacementStore: agentPlacementStoreVersion,
  Approvals: approvalsVersion,
  BlobStore: blobStoreVersion,
  ChatSessions: chatSessionsVersion,
  Clock: clockVersion,
  ConnectionSettingsStore: connectionSettingsStoreVersion,
  ConnectorClient: connectorClientVersion,
  Coordination: coordinationVersion,
  DefinitionStore: definitionStoreVersion,
  DeployTarget: deployTargetVersion,
  Digest: digestVersion,
  FolderReader: folderReaderVersion,
  Harness: harnessVersion,
  HarnessBridgeServer: harnessBridgeServerVersion,
  HostSettingsStore: hostSettingsStoreVersion,
  HttpClient: httpClientVersion,
  IdGenerator: idGeneratorVersion,
  InstructionTrustStore: instructionTrustStoreVersion,
  Integration: integrationVersion,
  KnowledgeProvider: knowledgeProviderVersion,
  LlmCache: llmCacheVersion,
  LlmProvider: llmProviderVersion,
  MessageReactions: messageReactionsVersion,
  MessagingSync: messagingSyncVersion,
  PasswordHasher: passwordHasherVersion,
  PluginFolderWriter: pluginFolderWriterVersion,
  ProgramProbe: programProbeVersion,
  RecordStore: recordStoreVersion,
  RemoteControl: remoteControlVersion,
  ResourceProbe: resourceProbeVersion,
  RunExecutor: runExecutorVersion,
  RunStore: runStoreVersion,
  Sandbox: sandboxVersion,
  SandboxSettingStore: sandboxSettingStoreVersion,
  Scheduler: schedulerVersion,
  Secrets: secretsVersion,
  ServiceSignIn: serviceSignInVersion,
  TeamRunControl: teamRunControlVersion,
  TeamStatus: teamStatusVersion,
  TokenStore: tokenStoreVersion,
  ToolApprovalStore: toolApprovalStoreVersion,
  ToolScriptHost: toolScriptHostVersion,
  ToolScriptIsolate: toolScriptIsolateVersion,
  TrustStore: trustStoreVersion,
  TunnelProvider: tunnelProviderVersion,
  TunnelResolver: tunnelResolverVersion,
  UnfencedRunConsentStore: unfencedRunConsentStoreVersion,
  Vcs: vcsVersion,
} as const;

/** The name of a port, such as "RunStore". */
export type PortName = keyof typeof portVersions;
