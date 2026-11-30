// The public API of @halonicjs/kernel-base: the yaml-free part of the app kernel
// that the engine loads. `@halonicjs/app` re-exports all of it, so callers above
// the engine import only `@halonicjs/app` (HAL-16764, HAL-21554).
export {
  type ApproveAllResult,
  approveAllShown,
  approveListedTools,
  approveWaitingTool,
  changesBeforeQuiet,
  changeWindowMs,
  keepsChanging,
  type ListedToolApprovalCheck,
  type ListedToolApprovalInput,
  NotShownToolError,
  type UnreadableApproval,
  type WaitingTool,
} from "./approve-listed-tools.ts";
export {
  ConnectorFactories,
  type ConnectorKind,
  connectorConfigOf,
} from "./connector-factories.ts";
export {
  allowedToolsCheck,
  allowsTool,
  type ConnectorToolCheckInput,
  checkConnectorTools,
  connectorToolServer,
  hasToolApproval,
  type NamedToolRevoke,
  revokeNamedTool,
} from "./connector-tool-check.ts";
export {
  knowledgeDocForModel,
  knowledgeHitForModel,
  maxKnowledgeRefLength,
} from "./knowledge-for-model.ts";
export {
  type KeptListedTool,
  type RefusedListedTool,
  readListedTool,
} from "./listed-tool.ts";
export {
  type ListedToolChangeLabel,
  listedToolChangeLabel,
} from "./listed-tool-change-label.ts";
export {
  httpToolServer,
  listedToolFingerprint,
  listedToolFingerprintPrefix,
  listedToolText,
  sameToolServer,
  stdioToolServer,
  strictCanonicalJson,
  writtenDigest,
} from "./listed-tool-fingerprint.ts";
export {
  approveNamedTool,
  type HiddenChange,
  type ListedToolChange,
  type ListedToolReview,
  listedToolChanges,
  type NamedToolApproval,
  type RefusedToolInReview,
  type ReviewedTool,
  reviewListedTools,
  type WaitingState,
} from "./listed-tool-review.ts";
export {
  escapeListedText,
  UntrustedText,
} from "./listed-tool-rules.ts";
export {
  lastMonths,
  type MonthSpend,
  monthOf,
  monthStartOf,
  spendByMonth,
} from "./month-spend.ts";
export {
  lastRunIndexKey,
  lastRunKey,
  lastRunKeyByHash,
  lastTickKey,
  queueKey,
  queueLostKey,
  routineRunId,
  routineRunPrefix,
  shortHash,
  signalRunId,
  signalsKey,
  skipsKeyByHash,
  tokensCheckedKey,
  utf8Length,
} from "./routine-ids.ts";
export {
  checkToolCall,
  type ToolCallCheck,
} from "./tool-call-check.ts";
export {
  type FencedTextsRequest,
  fencedTextsNotice,
  toolForModel,
  toolResultForModel,
} from "./tool-for-model.ts";
export {
  listedToolName,
  type OfferedDeclaredTool,
  type OfferedListedTool,
  type OfferedTool,
  readToolListing,
  type ToolListing,
  type ToolListingInput,
  type ToolRefusal,
  workspaceRisksOf,
} from "./tool-listing.ts";
export {
  treeCost,
  treeUnpriced,
  treeUsage,
} from "./tree-cost.ts";
export {
  fenceEnd,
  fenceStart,
  fenceUntrusted,
} from "./untrusted-fence.ts";
