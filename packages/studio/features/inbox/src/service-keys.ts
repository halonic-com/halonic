// The Inbox's service keys, apart from `api.ts` so `feature.ts` reaches them without the cards
// `api.ts` also exports: the feature boots with no React loaded (HAL-21562).
import { type ServiceKey, serviceKey } from "@halonicjs/app";
import type { Notifier } from "@halonicjs/studio-services";
import type { ApprovalKey } from "./approval-key.ts";
import type { Inbox } from "./inbox.ts";
import type { InboxReader } from "./inbox-reader.ts";
import type { InboxRuns } from "./inbox-runs.ts";
import type { InboxViewState } from "./inbox-view-state.ts";
import type { InboxNotices } from "./notices/inbox-notices.ts";
import type { ProposalDecisions } from "./proposal-decisions.ts";
import type { InboxRequests } from "./request/inbox-requests.ts";
import type { HeldAgents } from "./sandbox/on-hold-setup-source.ts";
import type { SandboxPasses, SandboxRefusals } from "./sandbox/sandbox-setup-source.ts";

/** The runs the Inbox reads and answers. The app provides it for each open workspace. */
export const InboxRunsService: ServiceKey<InboxRuns> = serviceKey<InboxRuns>("inbox.runs");

/** The open workspace's Inbox: its items, count and your answers. */
export const InboxService: ServiceKey<Inbox> = serviceKey<Inbox>("inbox");

/**
 * What the open workspace's Inbox pages show and were asked to show: the shown item and runs, an
 * ask to open an item or the request form, and notes set aside. Apart from `InboxService`, which
 * holds no page state (HAL-21571).
 */
export const InboxViewStateService: ServiceKey<InboxViewState> =
  serviceKey<InboxViewState>("inbox.view");

/**
 * The open workspace's Inbox as plain data, for a renderer other than the desktop's screens: rows
 * read by range, changes by id, and Approve and Reject by id (`inbox.ranged-reads`).
 */
export const InboxReaderService: ServiceKey<InboxReader> = serviceKey<InboxReader>("inbox.reader");

/**
 * The workflows the Inbox can start as requests. The app provides it for each open workspace; without
 * it the Inbox shows no request form.
 */
export const InboxRequestsService: ServiceKey<InboxRequests> =
  serviceKey<InboxRequests>("inbox.requests");

/**
 * The notices the Inbox shows under Needs you. The app provides it for each open workspace; without
 * it the Inbox has no Notices section.
 */
export const InboxNoticesService: ServiceKey<InboxNotices> =
  serviceKey<InboxNotices>("inbox.notices");

/**
 * The runs the sandbox row reads. The app provides it for each open workspace; without it, or
 * without a `SandboxStartCheck`, the Inbox has no sandbox row.
 */
export const SandboxRefusalsService: ServiceKey<SandboxRefusals> =
  serviceKey<SandboxRefusals>("inbox.sandbox-refusals");

/**
 * The agents whose On this computer choice is on hold and that a routine ran in the sandbox since,
 * one Inbox row each (checklist 3.8). The app provides it for each open workspace where Studio can
 * choose where an agent runs; without it the Inbox has no on-hold rows.
 */
export const HeldAgentsService: ServiceKey<HeldAgents> =
  serviceKey<HeldAgents>("inbox.held-agents");

/**
 * Tells the Inbox when a sandbox check passed on another screen, such as a run page's **Check
 * again**, so the row moves to Notices at once. Optional: without it the row learns of a pass only
 * from its own card.
 */
export const SandboxPassesService: ServiceKey<SandboxPasses> =
  serviceKey<SandboxPasses>("inbox.sandbox-passes");

/**
 * Accept, Reject and Undo on the workspace's run proposals. The app provides it with the agent
 * host, where it lists proposals; without it Needs you says they show only in the desktop app or
 * in a terminal on your computer, and a proposal opens with its changes and the terminal command
 * that decides them (HAL-15986).
 */
export const ProposalDecisionsService: ServiceKey<ProposalDecisions> =
  serviceKey<ProposalDecisions>("inbox.proposal-decisions");

/** What the served Studio knows about the workspace it serves, for Needs you's next step. */
export interface ServedHomeHint {
  /** Whether the computer serves the sample workspace. */
  isSample(): boolean;
}

/**
 * The served Studio's hint for Home's Needs you (`inbox.home-next-step`). Only a served Studio
 * provides it: with it, Needs you says under "Nothing is waiting for you." where runs come from,
 * and on the sample how to start one; without it, as in the desktop app, the one line stays.
 */
export const ServedHomeHintService: ServiceKey<ServedHomeHint> =
  serviceKey<ServedHomeHint>("inbox.served-home-hint");

/**
 * The folder's desktop notifications, such as the shell's `ShellNotifier`. With it and the agents'
 * `AgentMessagingService`, the Inbox shows a notification for a new card, question or finished
 * work, and a click opens the Inbox on it (`inbox.agent-notifications-start`); without it, as in a
 * browser, nothing shows. The app disposes it with the folder.
 */
export const AgentNotifierService: ServiceKey<Notifier> =
  serviceKey<Notifier>("inbox.agent-notifier");

/**
 * This computer's approval key, for the line on an approve the shell couldn't confirm
 * (`inbox.answer-refused`). Only the desktop app provides it: with it the line names the OS's
 * password store and offers **Show folder** for another computer's key; without it, as in the
 * served and phone Studios, the line names neither.
 */
export const ApprovalKeyService: ServiceKey<ApprovalKey> =
  serviceKey<ApprovalKey>("inbox.approval-key");
