import type { Step } from "./runner.ts";
import { addAccount } from "./steps/add-account.ts";
import { cardDecision, cardHire, cardStrategy } from "./steps/approval-cards.ts";
import { cardCannotRun } from "./steps/cannot-run-card.ts";
import {
  cardCheckbox,
  cardOneQuestion,
  cardPlan,
  cardSuggestedTasks,
  cardVerdicts,
  cardYesNo,
} from "./steps/card-kinds.ts";
import { cardWrittenAnswer } from "./steps/card-written-answer.ts";
import { changesHelpRow } from "./steps/changes-help-row.ts";
import { changesNewTab } from "./steps/changes-new-tab.ts";
import { changesPlainLists } from "./steps/changes-plain-lists.ts";
import { changesPullRequests } from "./steps/changes-pull-requests.ts";
import { closeWorkspace } from "./steps/close-workspace.ts";
import { codeChangedChip } from "./steps/code-changed-chip.ts";
import { codeFolderOffer } from "./steps/code-folder-offer.ts";
import { codeFolderOpen } from "./steps/code-folder-open.ts";
import { codePage } from "./steps/code-page.ts";
import { connectPaperclip } from "./steps/connect-paperclip.ts";
import { cardConnection } from "./steps/connection-card.ts";
import { accountSwitcher, connectionRow, httpsOnly } from "./steps/connections.ts";
import { demoWorkspace } from "./steps/demo-workspace.ts";
import { engineAnswers } from "./steps/engine-answers.ts";
import { feedbackFrozenBox } from "./steps/feedback-frozen-box.ts";
import { feedbackOffline } from "./steps/feedback-offline.ts";
import { fileReviewBar } from "./steps/file-review.ts";
import { fileMenuToast, newFileDialog } from "./steps/files-kit.ts";
import { filesTreeSearch } from "./steps/files-tree.ts";
import { firstRunNarrow } from "./steps/first-run-narrow.ts";
import { firstRunWon } from "./steps/first-run-won.ts";
import { firstRunWonNarrow } from "./steps/first-run-won-narrow.ts";
import { focusRingAfterPointer } from "./steps/focus-ring.ts";
import { harnessModel } from "./steps/harness-model.ts";
import { homeNeedsYou } from "./steps/home-needs-you.ts";
import { homePinnedChats } from "./steps/home-pinned-chats.ts";
import { inboxAnswer } from "./steps/inbox-answer.ts";
import { inboxListColumn } from "./steps/inbox-list-column.ts";
import { libraryListColumn } from "./steps/library-list-column.ts";
import { librarySections } from "./steps/library-sections.ts";
import { messengerAccountPins } from "./steps/messenger-account-pins.ts";
import { messengerEmpty } from "./steps/messenger-empty.ts";
import { messengerInStudio } from "./steps/messenger-in-studio.ts";
import { messengerFramedList, messengerPins } from "./steps/messenger-list.ts";
import { messengerSend } from "./steps/messenger-send.ts";
import { messengerTeam } from "./steps/messenger-team.ts";
import { moreFollowsRail } from "./steps/more-follows-rail.ts";
import { noticeBell } from "./steps/notice-bell.ts";
import { placesOpen } from "./steps/places-open.ts";
import { quickAskBoxLook } from "./steps/quick-ask-look.ts";
import { quickAskOffline } from "./steps/quick-ask-offline.ts";
import { railCurrent } from "./steps/rail-current.ts";
import { railDarkDrawing } from "./steps/rail-dark-drawing.ts";
import { railEntryWindow } from "./steps/rail-entry-window.ts";
import { railFront } from "./steps/rail-front.ts";
import { railNewTab } from "./steps/rail-new-tab.ts";
import { railNewTabKey } from "./steps/rail-new-tab-key.ts";
import { railTablet } from "./steps/rail-tablet.ts";
import { railWaitingCount } from "./steps/rail-waiting-count.ts";
import { renameLine } from "./steps/rename-line.ts";
import { restartKeepsSignIn } from "./steps/restart-sign-in.ts";
import { runCanvasFailed } from "./steps/run-canvas-failed.ts";
import { cardJoin, cardSecret, cardTool } from "./steps/run-cards.ts";
import { runsFilters } from "./steps/runs-filters.ts";
import { runsListColumn } from "./steps/runs-list-column.ts";
import { runsReady } from "./steps/runs-ready.ts";
import { sandboxWslSetup } from "./steps/sandbox-wsl-setup.ts";
import { overviewRecap, searchTask } from "./steps/search-overview.ts";
import { settingsFormats, settingsTheme } from "./steps/settings-display.ts";
import { settingsHostSections } from "./steps/settings-host.ts";
import { settingsTwoColumns } from "./steps/settings-two-columns.ts";
import { disconnect, startMenuShortcuts } from "./steps/shortcuts-disconnect.ts";
import { tabTooltip } from "./steps/tab-tooltip.ts";
import { chatComesBack, keyHeld } from "./steps/try-it.ts";
import { waitCardAnswers } from "./steps/wait-card.ts";
import { windowTabs } from "./steps/window-tabs.ts";

/**
 * The click test's steps, in the order a person takes them: HAL-17897's phase 1 list up to
 * Connect Paperclip, then Connections (HAL-18868), with a full restart that must keep the
 * sign-in after the connection row (HAL-19839), and the rest of the phase 1 list on the
 * connected Paperclip (HAL-18354), with Messenger's Team after the Messenger's pins, as it lists
 * the connected Paperclip's agents (HAL-22081), and quick ask's box after the Start menu
 * shortcuts, as it needs the connected agents for its chip (HAL-20826), then quick ask while Paperclip
 * can't be reached (HAL-21526), which gives it back, and the card kinds after them, which want
 * the Inbox empty, each seeding its own cards (HAL-19002), then a card Halonic can't run, which
 * it leaves open (HAL-21313), then Send feedback while Studio can't reach Paperclip, which
 * needs the connection (HAL-21363), then the feedback overlay's box over the Help menu, as the
 * shortcut is let through unheard without the connection (HAL-21543), and Disconnect last of
 * them, then the
 * Studio basics (HAL-18866), with Close workspace last of them because it leaves the window on
 * Welcome, then Settings (HAL-18867), whose steps open the demo again first, then the Try it steps (HAL-18869),
 * which read step 1's chat in the reopened demo, then Writer's Model page in Codex (HAL-18930),
 * on Writer's page as Try it leaves it, then the rename line on that page (HAL-20298), which
 * puts Writer's name back, then the other places (HAL-18870), then the focus ring
 * after Open demo, which closes and reopens the demo, then the first run's win (HAL-22406),
 * after Disconnect and before the wait card: its Close shows Run again only while nothing waits
 * in Needs you, and Run again leaves a run waiting, so the wait card counts the cards before its
 * Send, then the wait card's answers, which leave their run waiting in the Inbox (HAL-20621),
 * then the Inbox's list column in a wide window (HAL-20772) and the rail's waiting count
 * (HAL-21413), then the Runs list's filters, which filter the wait card's run (HAL-21418),
 * then Home's Needs you (HAL-22439), which starts four runs of its own, after the Runs filters
 * that read the wait card's run,
 * then the file tree (HAL-20764), which
 * switches the sidebar from the places to Files and back, then the kit's menu, toast and dialog in
 * that Files view and its tooltip in the window tabs (HAL-20752), then the rail in the wide window
 * (HAL-20944), then the first run in a phone-wide window (HAL-22374), which closes the demo to
 * start the first run over, then a routine's failed run in Notices (HAL-20794), which closes the
 * demo and
 * leaves a notice in the Inbox, before Changes turns history on: with history on and no version,
 * Run now asks to make the routine live (HAL-21233), then Changes' plain rows (HAL-21397), late
 * because it turns on the demo's history, then a Ctrl-click and Ctrl Enter on a row of that list,
 * which each open the row's item in a new tab and close that tab again (HAL-22658),
 * then the Library's list column in a wide window (HAL-21710), then Home's pinned chats
 * (HAL-22607), which start four AI chats and leave three of them pinned, then Ctrl Enter on the
 * rail's Inbox, which opens it in a new tab and closes that tab again (HAL-22641), then the WSL setup
 * from the pre-release's parts (HAL-22125), late because agents may run in the sandbox once it is
 * ready,
 * then Code's page from the rail
 * (HAL-21076), then Code's Changed chip (HAL-21371) and the file tab's review bar (HAL-21350),
 * which each seed a change to review and accept it, and last a code folder opened through the
 * folder picker (HAL-22571), which leaves the window on that folder. Before Code's page come the rail's names at a tablet's width (HAL-22564), the More page in a
 * window as narrow as a phone, a Ctrl-click on the rail's Inbox, which opens it in a new tab and
 * closes that tab again (HAL-22416), and the rail after a change made outside Studio
 * (HAL-21422), which removes the demo's one code file and writes it back, so Code's page reads
 * the rail after it.
 * The Paperclip
 * steps come straight after Connect Paperclip because a restart after a failing step
 * signed step 3's connection out (runs 45722257989 to 45733391864, HAL-19027), so a failure in
 * between would fail them too; the restart step now checks that this no longer happens.
 */
export const clickTestSteps: readonly Step[] = [
  engineAnswers,
  messengerEmpty,
  connectPaperclip,
  accountSwitcher,
  connectionRow,
  restartKeepsSignIn,
  httpsOnly,
  addAccount,
  inboxAnswer,
  messengerSend,
  messengerFramedList,
  messengerPins,
  messengerAccountPins,
  messengerTeam,
  searchTask,
  overviewRecap,
  startMenuShortcuts,
  quickAskBoxLook,
  quickAskOffline,
  cardYesNo,
  cardPlan,
  cardWrittenAnswer,
  cardOneQuestion,
  cardCheckbox,
  cardVerdicts,
  cardSuggestedTasks,
  cardHire,
  cardStrategy,
  cardDecision,
  cardTool,
  cardSecret,
  cardJoin,
  cardConnection,
  cardCannotRun,
  feedbackOffline,
  feedbackFrozenBox,
  disconnect,
  demoWorkspace,
  runsReady,
  windowTabs,
  closeWorkspace,
  settingsTheme,
  settingsFormats,
  settingsTwoColumns,
  settingsHostSections,
  chatComesBack,
  keyHeld,
  harnessModel,
  renameLine,
  placesOpen,
  focusRingAfterPointer,
  firstRunWonNarrow,
  firstRunWon,
  waitCardAnswers,
  inboxListColumn,
  runsListColumn,
  railWaitingCount,
  runsFilters,
  homeNeedsYou,
  messengerInStudio,
  filesTreeSearch,
  fileMenuToast,
  newFileDialog,
  tabTooltip,
  railCurrent,
  firstRunNarrow,
  railDarkDrawing,
  noticeBell,
  changesPlainLists,
  changesNewTab,
  changesPullRequests,
  changesHelpRow,
  runCanvasFailed,
  librarySections,
  libraryListColumn,
  homePinnedChats,
  railNewTabKey,
  sandboxWslSetup,
  railEntryWindow,
  railTablet,
  moreFollowsRail,
  railNewTab,
  railFront,
  codePage,
  codeChangedChip,
  fileReviewBar,
  codeFolderOpen,
  codeFolderOffer,
];
