// The public API of @halonicjs/workspace. Internal code imports by relative path.

export { callModelName, modelPrice } from "./call-model.ts";
export { sameSettings } from "./checks/integration-settings.ts";
export { providerIsLocal } from "./checks/local-only.ts";
export { type FolderLayout, folderLayoutOf } from "./code-folder.ts";
export {
  type CopiedWorkspace,
  type CopyWorkspaceError,
  copyWorkspace,
} from "./copy-workspace.ts";
export {
  type DeclaredToolEntry,
  type DeclaredToolsByConnector,
  declaredToolsOf,
} from "./declared-tools.ts";
export { defaultHub, defaultHubPath, defaultHubText } from "./default-hub.ts";
export {
  connectorToolsOf,
  definitionsOf,
  definitionsVersion,
  type HubDefinitions,
  type RunStartDefinitions,
  runDefinitionsOf,
} from "./definitions.ts";
export {
  type ExtractedHub,
  type ExtractHubError,
  type ExtractHubOptions,
  extractHub,
} from "./extract-hub.ts";
export {
  type ExtractError,
  type ExtractFile,
  type ExtractPart,
  type ExtractPlan,
  type ExtractSettings,
  planHubExtract,
} from "./extract-plan.ts";
export { harnessWorkingFolders } from "./harness-working-folders.ts";
export { hasBudget } from "./has-budget.ts";
export {
  type CreatedWorkspace,
  type CreateWorkspaceError,
  type CreateWorkspaceOptions,
  createWorkspace,
  gitIgnoreLines,
  gitIgnorePath,
  type InitializedWorkspace,
  type InitWorkspaceError,
  type InitWorkspaceOptions,
  initWorkspace,
} from "./init-workspace.ts";
export {
  filesOf,
  type LoadedFile,
  type LoadedFileOf,
  type LoadedWorkspace,
  type LoadWorkspaceOptions,
  loadWorkspace,
  type WorkspaceIssue,
} from "./load-workspace.ts";
export {
  addKeyFix,
  ManyUsersSubscriptionError,
  manyUsersSubscriptionCode,
  manyUsersSubscriptionMessage,
  type SignInAgent,
  signInAgents,
} from "./many-users-subscription.ts";
export {
  manyUsersUnpricedMessage,
  manyUsersUnpricedModelCode,
  stopsAtCostWithManyUsers,
  type UnpricedAgent,
  unpricedAgents,
} from "./many-users-unpriced.ts";
export { misplacedFileCode } from "./misplaced-files.ts";
export {
  PAPERCLIP_CONNECTIONS_FOLDER,
  type PaperclipConnectionFile,
  type PaperclipConnections,
  readPaperclipConnections,
} from "./paperclip-connections.ts";
export { type PlaceMatch, placeOf, settingsPath } from "./places.ts";
export {
  isNoCostOnThisMachine,
  isOnThisMachine,
  isPayPerUse,
  providerHost,
} from "./provider-cost.ts";
export {
  type ModelTarget,
  modelAliases,
  type ResolvedModelTarget,
  resolveModel,
} from "./resolve-model.ts";
export { maxRuleFileBytes } from "./rule-files.ts";
export {
  errorsStoppingRun,
  namedInStep,
  type StepName,
  startsAProgram,
  unknownDefaultModelCode,
  usesDefaultModel,
  type WorkflowRef,
  type WorkflowUses,
  workflowUses,
} from "./run-problems.ts";
export { skillFileOf } from "./skill-file.ts";
export { snapshotInputOf } from "./snapshot-input.ts";
export {
  readTokens,
  type TokenDue,
  type TokenDueLevel,
  type TokenEntry,
  type TokensProblem,
  tokenDue,
  tokensFileName,
} from "./tokens.ts";
export { type AgentTrustContent, agentsTrustContent } from "./trust-agents.ts";
export {
  type ChangedAgent,
  type ChangedConnector,
  type ChangedIntegration,
  type ChangedItem,
  type ChangedProvider,
  type IntegrationAdditions,
  type ItemChanges,
  integrationAdditions,
  type TrustChanges,
  trustChanges,
} from "./trust-changes.ts";
export {
  type ConnectorTrustContent,
  type RefusedItem,
  type RefusedKind,
  type TrustContent,
  type TrustContentInput,
  trustContent,
} from "./trust-content.ts";
export { trustFingerprint, trustFingerprintPrefix } from "./trust-fingerprint.ts";
export {
  type IntegrationFile,
  integrationCodeDigest,
} from "./trust-integration-code.ts";
export {
  type IntegrationTrustContent,
  integrationSettingAddresses,
  integrationsTrustContent,
  type LocalIntegrationInput,
  type SecretTrustContent,
  type ToolTrustContent,
} from "./trust-integrations.ts";
export {
  type ProvidersTrustContent,
  type ProviderTrustContent,
  providersTrustContent,
  type RefusedProvider,
} from "./trust-providers.ts";
export { secretReference } from "./trust-secret.ts";
export { reachesOnlyTheTestModel, type TrustSkipInput } from "./trust-skip.ts";
export { type TrustUrl, trustUrl } from "./trust-url.ts";
export { isUnreadable, unreadableFileError, unreadableFolderError } from "./unreadable.ts";
export { VersionFolder } from "./version-folder.ts";
export { type VersionReader, VersionSource } from "./version-source.ts";
