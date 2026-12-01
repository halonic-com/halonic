// The public API of @halonicjs/app. Everything else in src/ is internal. The
// yaml-free part the engine loads lives in @halonicjs/kernel-base and is re-exported here.
export {
  type ApproveAllResult,
  allowedToolsCheck,
  allowsTool,
  approveAllShown,
  approveListedTools,
  approveNamedTool,
  approveWaitingTool,
  ConnectorFactories,
  type ConnectorKind,
  type ConnectorToolCheckInput,
  changesBeforeQuiet,
  changeWindowMs,
  checkConnectorTools,
  checkToolCall,
  connectorConfigOf,
  connectorToolServer,
  escapeListedText,
  type FencedTextsRequest,
  fencedTextsNotice,
  fenceEnd,
  fenceStart,
  fenceUntrusted,
  type HiddenChange,
  hasToolApproval,
  httpToolServer,
  type KeptListedTool,
  keepsChanging,
  knowledgeDocForModel,
  knowledgeHitForModel,
  type ListedToolApprovalCheck,
  type ListedToolApprovalInput,
  type ListedToolChange,
  type ListedToolChangeLabel,
  type ListedToolReview,
  lastMonths,
  lastRunIndexKey,
  lastRunKey,
  lastRunKeyByHash,
  lastTickKey,
  listedToolChangeLabel,
  listedToolChanges,
  listedToolFingerprint,
  listedToolFingerprintPrefix,
  listedToolName,
  listedToolText,
  type MonthSpend,
  maxKnowledgeRefLength,
  monthOf,
  monthStartOf,
  type NamedToolApproval,
  type NamedToolRevoke,
  NotShownToolError,
  type OfferedDeclaredTool,
  type OfferedListedTool,
  type OfferedTool,
  queueKey,
  queueLostKey,
  type RefusedListedTool,
  type RefusedToolInReview,
  type ReviewedTool,
  readListedTool,
  readToolListing,
  reviewListedTools,
  revokeNamedTool,
  routineRunId,
  routineRunPrefix,
  sameToolServer,
  shortHash,
  signalRunId,
  signalsKey,
  skipsKeyByHash,
  spendByMonth,
  stdioToolServer,
  strictCanonicalJson,
  type ToolCallCheck,
  type ToolListing,
  type ToolListingInput,
  type ToolRefusal,
  tokensCheckedKey,
  toolForModel,
  toolResultForModel,
  treeCost,
  treeUnpriced,
  treeUsage,
  type UnreadableApproval,
  UntrustedText,
  utf8Length,
  type WaitingState,
  type WaitingTool,
  workspaceRisksOf,
  writtenDigest,
} from "@halonicjs/kernel-base";
export {
  AgentPlacement,
  type AgentPlacementOptions,
  agentFingerprint,
  agentFingerprintPrefix,
  type PlacementAnswer,
  type PlacementReader,
  type PlacementRefusal,
  type PlacementSubject,
  type SandboxReason,
} from "./agent-placement.ts";
export {
  type AnswerApprovalStatus,
  ApprovalDesk,
  type ApprovalDeskParts,
  type ApprovalEvents,
  type ApprovalOutcome,
  type ApprovalRequest,
  approvalSignedText,
  approvalTimerKey,
} from "./approval-desk.ts";
export { changesBetween, ListCursorError, pageOf } from "./boundary-lists.ts";
export {
  type CommandFailure,
  type CommandMessage,
  type CommandReply,
  commandFailure,
  commandMessage,
  commandReply,
  type EventEnvelope,
  eventEnvelope,
  type Identified,
  type ListChange,
  type ListedItem,
  type ListPage,
  type ListRange,
  listChange,
  listedItem,
  listPage,
  listRange,
  maxRangeCount,
} from "./boundary-schema.ts";
export { appBoundarySpec, appBoundaryVersion } from "./boundary-spec.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./changes/index.ts";
export { type ChatFailureCause, chatFailureCauseOf } from "./chat-failure.ts";
export { chatFailureOf } from "./chat-run-failure.ts";
export {
  type ChatAnswer,
  type ChatAnswerEnd,
  type ChatAnswerListener,
  type ChatAnswerRequest,
  ChatService,
  type ChatSettings,
  type ChatTool,
  defaultTurnLimit,
  maxTurnLimit,
  minTurnLimit,
} from "./chat-service.ts";
export {
  type CollectionTextError,
  readCollectionName,
  renameCollectionText,
} from "./collection-text.ts";
export {
  CommandBus,
  CommandError,
  type CommandHandler,
  type CommandInput,
  type CommandMap,
  type CommandSpec,
} from "./command-bus.ts";
export { type CommandFinder, commandPaths } from "./command-paths.ts";
export {
  ConnectionSettings,
  type ConnectionSettingsOptions,
  type SendingCheck,
  type SendingSettings,
} from "./connection-settings.ts";
export { connectorBaseEnv, connectorInheritedEnv } from "./connector-base-env.ts";
export { connectorFiles, unreadableConnectorFile } from "./connector-files.ts";
export {
  type ConnectorPause,
  ConnectorPausedError,
  type ConnectorPauseKey,
  type ConnectorPauseReason,
  ConnectorPauses,
  type ConnectorPausesOptions,
  type ConnectorPauseWhy,
  connectorPausesCollection,
  type PauseMade,
} from "./connector-pauses.ts";
export {
  checkPinVersion,
  checkResolvedVersion,
  type PinnedPackage,
  type PinRegistry,
} from "./connector-pin.ts";
export {
  type ConnectorTrouble,
  type ConnectorTroubleKind,
  connectorTroubleOf,
  hiddenField,
  maxShownFieldLength,
  shownField,
} from "./connector-trouble.ts";
export { type ConnectorTrustFields, connectorTrustFields } from "./connector-trust-fields.ts";
export { type ChosenDeployment, chooseDeployment } from "./deploy/choose-deployment.ts";
export { type DeployNews, deployNews, hasNews } from "./deploy/deploy-news.ts";
export {
  type CloudflareProblem,
  type DeployReaches,
  deployReaches,
} from "./deploy/deploy-reaches.ts";
export {
  createDeployService,
  type DeployInput,
  type DeployOutcome,
  type DeployQuestions,
  type DeployService,
  type DeployServiceDeps,
} from "./deploy/deploy-service.ts";
export { deploymentRefOf } from "./deploy/deployment-ref.ts";
export {
  type DetectedHarness,
  type DoctorLine,
  type DoctorStatus,
  type DoctorSummary,
  doctorSummary,
  type HarnessAgent,
  type HarnessesLine,
  type HarnessProblem,
  harnessesLine,
  type InstalledHarness,
  type RefusedHarnessModel,
  type SignedOutAgent,
} from "./doctor-checks.ts";
export {
  type AnyDoctorLine,
  type DefaultModelCause,
  type DefaultModelInput,
  type DefaultModelLine,
  type DefaultModelTarget,
  type DoctorAction,
  type DoctorCause,
  type DoctorLineId,
  defaultAlias,
  defaultModelLine,
  doctorLineActions,
  type LastRunInput,
  type LastRunLine,
  lastRunLine,
  runCause,
} from "./doctor-first-run.ts";
export {
  type DataSpace,
  type DiskLine,
  diskLine,
  type NetworkLine,
  type NetworkProblem,
  type NodeLine,
  type NodeProblem,
  networkLine,
  nodeLine,
  type SandboxLine,
  sandboxLine,
  type WorkspaceLine,
  type WorkspaceTrust,
  workspaceLine,
} from "./doctor-lines.ts";
export {
  type AliasProvider,
  type DoctorProvider,
  type ModelProblem,
  type ModelProviderState,
  type ModelsLine,
  modelsLine,
  type ProviderReport,
} from "./doctor-models-line.ts";
export { type MxcLine, mxcLine } from "./doctor-mxc-line.ts";
export {
  type DoctorPluginProblem,
  type PluginRecordProblem,
  type PluginsFolderAccess,
  type PluginsLine,
  pluginsLine,
} from "./doctor-plugins-line.ts";
export { type ProfileLine, type ProfileProblem, profileLine } from "./doctor-profile-line.ts";
export {
  type SecretsFound,
  type SecretsLine,
  type SecretUser,
  secretsLine,
  type UsedSecret,
} from "./doctor-secrets-line.ts";
export {
  type DoctorReport,
  DoctorService,
  type DoctorServiceOptions,
  type DoctorWorkspace,
} from "./doctor-service.ts";
export {
  type AgentSettingsFolder,
  type DoctorHarness,
  signedOutAgents,
} from "./doctor-sign-ins.ts";
export {
  doctorCheckLimitMs,
  type LimitedCheck,
  type TimedOutLine,
} from "./doctor-time-limit.ts";
export {
  type HarnessCallsProviderType,
  type WebSearchingAgent,
  webSearchingAgents,
} from "./doctor-web-search.ts";
export { EngineNotAnswering } from "./engine-not-answering.ts";
export {
  EventBus,
  type EventListener,
  type EventMap,
  type ListenerErrorHandler,
} from "./event-bus.ts";
export {
  connectorNotStartedLine,
  type FailedCallKey,
  type FailedCallName,
  type FailedCallText,
  type FailedCallValue,
  failedCallLine,
  failedCallParts,
} from "./failed-call-line.ts";
export {
  type ConnectorStartCause,
  escapedCause,
  type FailedToolCall,
  failedToolCalls,
  type RunFailedCall,
} from "./failed-call-model.ts";
export { failedCallWords } from "./failed-call-words.ts";
export {
  type FailedModel,
  type FailedStart,
  failedModelOf,
  failedStartOf,
  type ProviderAddressOf,
  type RunFailedEvent,
  type RunFailedFacts,
  type WorkspaceModels,
  workspaceModelsOf,
} from "./failed-model.ts";
export {
  type FeedbackArea,
  type FeedbackCapture,
  type FeedbackStill,
  type FeedbackStillSize,
  feedbackCaptureKey,
  type ScreenAccess,
} from "./feedback-capture.ts";
export {
  halonicCommand,
  isWindowsFolder,
  reviewToolsCommand,
  startRunCommand,
} from "./halonic-command.ts";
export {
  type HostSetting,
  HostSettings,
  type HostSettingsListener,
  type HostSettingsOptions,
  hostSetting,
  hostSettingsKey,
} from "./host-settings.ts";
export {
  type HubWorkflow,
  hubWorkflows,
  lookUpWorkflow,
  type WorkflowDefinition,
  type WorkflowLookup,
  workflowIn,
} from "./hub-workflows.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./instruction-trust-exports.ts";
export {
  type IntegrationFolder,
  type IntegrationFolderProblem,
  MAX_INTEGRATION_BYTES,
  MAX_INTEGRATION_ENTRIES,
  readIntegrationFolder,
} from "./integration-folder.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./integration-log/index.ts";
export {
  editKnowledgeText,
  type KnowledgeChange,
  type KnowledgeLookupMode,
  type KnowledgeParts,
  type KnowledgeTextError,
  readKnowledgeText,
} from "./knowledge-text.ts";
export { LiveRoutines, type LiveRoutinesOptions } from "./live-routines.ts";
export { actsAtOnce, type LiveState, type LiveStateInput, liveState } from "./live-state.ts";
export {
  type LiveVersion,
  type LiveVersionReader,
  liveVersionOf,
} from "./live-version.ts";
export {
  integrationSheetProblems,
  integrationsFolder,
  type LocalIntegrationSheet,
  readIntegrationSheets,
  readLocalIntegrations,
} from "./local-integrations.ts";
export {
  type DownloadedModelSource,
  detectLocalModels,
  type LocalModels,
  ollamaDownloadedModelSource,
  ollamaDownloadedModels,
} from "./local-models.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./model-choice-exports.ts";
export { defaultCurrency, type MoneyAmountOptions, moneyAmount } from "./money-amount.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./navigation-exports.ts";
export {
  type NewAgentsRun,
  newAgentPlacement,
  newAgentsRun,
} from "./new-agent-placement.ts";
export {
  itemPathIn,
  libraryItemPath,
  type NewConnectorTransport,
  type NewLibraryFile,
  type NewLibraryItem,
  type NewLibraryItemError,
  newLibraryFile,
} from "./new-library-item.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./no-sandbox/index.ts";
export {
  checkOutsideRunCall,
  type OutsideRunCall,
  type OutsideRunCheck,
} from "./outside-run-gate.ts";
export {
  checkPackageRunnerLaunch,
  isPackageRunner,
  programName,
  type StdioTransport,
} from "./package-runner.ts";
export { readPackageSpec } from "./package-spec.ts";
export { isPackageManagerVariable } from "./pin-overrides.ts";
export { pinnedRunnerArgs } from "./pinned-args.ts";
export { plainDataProblem } from "./plain-data.ts";
export {
  type PluginBackendChoices,
  PluginBackendNotTrustedError,
  PluginBackendStart,
  type PluginBackendStartOptions,
  type PluginBackendTrustReason,
  PluginSecretNameMissingError,
  pluginBackendChoices,
  type StartTrustedBackend,
  type TrustedPluginBackend,
} from "./plugin-backend.ts";
export {
  type BuiltPlugin,
  buildWorkspacePlugin,
  type PluginBuildProblem,
  type PluginRuntime,
  type RuntimeAction,
  type UnavailableTool,
  type WorkspaceCommit,
  type WorkspacePluginRequest,
} from "./plugin-build/build-workspace-plugin.ts";
export {
  type AddPluginCommand,
  type PluginCommands,
  type PluginCommandsHost,
  registerPluginCommands,
  type TrustPluginCommand,
} from "./plugin-commands.ts";
export {
  PluginConnector,
  type PluginConnectorOptions,
  type PluginConnectorPart,
  type PluginPartUnavailable,
  type PluginPartUnavailableReason,
  pluginPartUnavailableReason,
} from "./plugin-connector.ts";
export {
  openPluginConnector,
  type PluginBackendRequest,
  PluginConnectorNotTrustedError,
  type PluginConnectorSources,
} from "./plugin-connector-opening.ts";
export {
  type PluginToolSet,
  type PluginUiContribution,
  trustedPluginTools,
  trustedPluginUi,
} from "./plugin-contributions.ts";
export {
  MAX_PLUGIN_BYTES,
  MAX_PLUGIN_ENTRIES,
  type PluginFolder,
  type PluginProblem,
  type ReadPluginFolderOptions,
  readPluginFolder,
} from "./plugin-folder.ts";
export {
  type PluginInstall,
  type PluginSource,
  pluginInstallsCollection,
} from "./plugin-installs.ts";
export {
  type LocalToolConfigInput,
  type LocalToolSettingsNotSet,
  LocalToolSettingsNotSetError,
  localToolConnectorConfig,
} from "./plugin-local-tool-config.ts";
export {
  isLocalToolSet,
  type LocalToolMxc,
  type LocalToolOpening,
  type LocalToolSet,
  type LocalToolState,
  type LocalToolUnavailable,
  LocalToolUnavailableError,
  localToolConnectorId,
  localToolStateOf,
  PluginLocalToolNotTrustedError,
  PluginLocalTools,
  type PluginLocalToolsOptions,
} from "./plugin-local-tools.ts";
export { pluginSecretName, pluginSecretNames } from "./plugin-secret-names.ts";
export { PluginService, type PluginServiceOptions } from "./plugin-service.ts";
export type {
  AddedPluginEntry,
  AddPluginOptions,
  BrokenPlugin,
  DeletePluginSecret,
  PluginAddRefusal,
  PluginEntry,
  PluginRemoveRefusal,
  PluginSignedOut,
  PluginTrustRefusal,
  PluginTrustRevoked,
  ReadPlugin,
  SignOutPlugin,
} from "./plugin-service-types.ts";
export {
  type PluginSettingProblem,
  PluginSettings,
  type PluginSettingValues,
  pluginSettingsCollection,
} from "./plugin-settings.ts";
export {
  declaredSignInTrustFacts,
  type PluginDeclaredHost,
  pluginClientSecretHosts,
  pluginClientSecretNames,
  type SignInTrustFacts,
  signInScopesLine,
  signInTokenHostDiffers,
  signInTokenHostWarning,
  signInTrustLine,
} from "./plugin-sign-in-trust.ts";
export { signInsNotConfirmed, signInsSignedOut } from "./plugin-signed-out.ts";
export { pluginFileChanges, pluginSourceFileChanges } from "./plugin-source-changes.ts";
export {
  checkPluginTrustNow,
  type PluginStartTrustOptions,
  type PluginStartTrustReason,
  type PluginStartTrustRefusal,
  type TrustedPluginFolder,
} from "./plugin-start-trust.ts";
export type { PluginTrustCheck, PluginTrustSubject } from "./plugin-trust.ts";
export {
  type PluginFileChanges,
  type PluginItemChanges,
  type PluginTrustChanges,
  pluginTrustChanges,
} from "./plugin-trust-changes.ts";
export {
  type PluginFileHash,
  type PluginHostContent,
  type PluginLocalToolContent,
  type PluginPart,
  type PluginSecretContent,
  type PluginSignInContent,
  type PluginToolContent,
  type PluginTrustContent,
  type PluginTrustInput,
  pluginTrustContent,
  pluginTrustFingerprint,
  pluginTrustFingerprintPrefix,
} from "./plugin-trust-content.ts";
export {
  type PluginProgramSecretSource,
  type PluginTrustFiles,
  type PluginTrustSection,
  pluginProgramSecretText,
  pluginTrustFileCap,
  pluginTrustFiles,
  pluginTrustLocationHeadings,
  pluginTrustMoreFilesText,
  pluginTrustRunsLabel,
  pluginTrustRunsText,
  pluginTrustSectionHeadings,
  pluginTrustSectionOrder,
  pluginTrustSections,
  pluginTrustToolsIntro,
} from "./plugin-trust-sections.ts";
export { type PreferenceStore, preferenceStoreKey } from "./preference-store.ts";
export {
  ProgramCopies,
  type ProgramCopyLease,
  ProgramCopyUnavailableError,
  type ProgramCopyVcs,
} from "./program-copies.ts";
export { type ProgramTrustFields, programTrustFields } from "./program-trust-fields.ts";
export { type Reference, referencesTo } from "./references-to.ts";
export { refusalStatusLine } from "./refusal-status.ts";
export {
  type DataFolder,
  type DataKind,
  type DataUsage,
  type DiskSpace,
  type LoadedModel,
  type LoadedModelSource,
  lowDiskBytes,
  type MemoryUsage,
  type ProviderModels,
  type Reading,
  ResourceReport,
  type ResourceReportOptions,
  type Resources,
} from "./resource-report.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./review-exports.ts";
export {
  type RoutineClock,
  routineClocks,
} from "./routine-clocks.ts";
export {
  type ListedRoutine,
  type LiveListInput,
  RoutineList,
} from "./routine-list.ts";
export type { RoutineOverlap } from "./routine-overlap.ts";
export type { RoutinePassResult } from "./routine-pass.ts";
export type { QueuedTimes } from "./routine-queue.ts";
export {
  EngineSchedule,
  nextRoutineAt,
  type RoutineHealth,
  type RunCounts,
  routineTickReadings,
  type TickingScheduler,
  type TickReadings,
} from "./routine-schedule.ts";
export {
  type DueFunction,
  RoutineScheduler,
  type RoutineSchedulerOptions,
  type RoutineStart,
  type ScheduledRun,
} from "./routine-scheduler.ts";
export {
  type SkipReason,
  type SkipRecord,
  SkipRecords,
  type TargetUnavailableWhy,
} from "./routine-skips.ts";
export type { UnavailableTime } from "./routine-targets.ts";
export type {
  RoutineFailure,
  RoutineFailureData,
  RoutineTickEvent,
  RoutineTickResult,
  RoutineTime,
} from "./routine-tick-result.ts";
export {
  type RoutineVersions,
  routineVersions,
  runningRoutine,
} from "./routine-versions.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./run-exports.ts";
export {
  type BusyRetries,
  isModelAlias,
  type RunFailure,
  runFailureOf,
} from "./run-failure-facts.ts";
export {
  type ProxyFailure,
  type ProxyProblem,
  proxyFailureOf,
} from "./run-failure-proxy.ts";
export type {
  SecretsFileUnreadableFailure,
  UnreadableSecretsFileFix,
} from "./run-failure-secrets-file.ts";
export {
  isSetupCause,
  setupFailureOf,
} from "./run-failure-setup.ts";
export {
  type PlanConcurrencyStop,
  type PlanReserve,
  type PlanRun,
  type PlanStop,
  type PlanUnitStop,
  planRunOf,
  planStopOf,
} from "./run-plan-stop.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./run-proposal-exports.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./sandbox-exports.ts";
export {
  SaveScheduler,
  type SaveSchedulerOptions,
  type SaveTimers,
  type SaveTrigger,
} from "./save-scheduler.ts";
export { withSavedLocalOnly } from "./saved-local-only.ts";
export { type SecretChange, type SecretInput, SecretService } from "./secret-service.ts";
export {
  type Disposable,
  ServiceError,
  type ServiceKey,
  ServiceRegistry,
  serviceKey,
} from "./service-registry.ts";
export {
  editSkillText,
  readSkillText,
  type SkillChange,
  type SkillHeaderField,
  type SkillParts,
  type SkillTextError,
} from "./skill-text.ts";
export { type TokensReport, TokensRoutine, type TokensRoutineOptions } from "./tokens-routine.ts";
export type {
  PersonTrustOrigin,
  TrustRefusal,
  TrustServiceOptions,
} from "./trust-record.ts";
export {
  type TrustCheck,
  type TrustCheckOptions,
  TrustService,
  type TrustShrink,
  type TrustSubject,
} from "./trust-service.ts";
export {
  type TrustSubjectInput,
  trustContentInputOf,
  trustSubjectOf,
} from "./trust-subject.ts";
export {
  IntegrationNotTrustedError,
  type IntegrationTrustReason,
  TrustedRunnerStart,
  type TrustedRunnerStartOptions,
  type TrustedRunnerSubject,
} from "./trusted-runner-start.ts";
export { UndoHistory, undoLimit } from "./undo-history.ts";
export { type ActiveRun, type Wait, waitsInProgress } from "./waits-in-progress.ts";
export {
  type ItemUsage,
  type LibraryItemKind,
  type LibraryItemRef,
  type Usage,
  whoUses,
} from "./who-uses.ts";
// biome-ignore lint/performance/noReExportAll: keeps the barrel under the file-size limit; the names are listed in that file
export * from "./workspace-exports.ts";
