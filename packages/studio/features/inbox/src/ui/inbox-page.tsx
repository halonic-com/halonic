import { AccountMenuHostService } from "@halonicjs/studio-feature-account-menu/api";
import {
  defaultRequesterPolicy,
  emptyActionCatalog,
} from "@halonicjs/studio-feature-action-steppers/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import { EmptyState, List, usePresentation } from "@halonicjs/studio-kit";
import { desktopOnlyActionSteps } from "@halonicjs/studio-services";
import {
  engineWords,
  engineWordsOf,
  type PlaceListPageProps,
  type PlaceSlotProps,
  type PlaceViewProps,
} from "@halonicjs/studio-shell";
import { useCallback, useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import {
  InboxNoticesService,
  InboxRequestsService,
  InboxService,
  InboxViewStateService,
  ProposalDecisionsService,
} from "../api.ts";
import { waits } from "../inbox-count.ts";
import { mergeNotices } from "../notices/merge-notices.ts";
import { agentServicesOf } from "./agent-services.ts";
import { AfterClose } from "./answered-view.tsx";
import { ApprovalKeyProvider } from "./approval-key-context.tsx";
import { DoneSection } from "./done-proposals.tsx";
import {
  currentRow,
  frameLookOf,
  InboxPanes,
  itemPaneClass,
  ListHeader,
  listClassOf,
  listEmptyOf,
  listScrollClass,
  needsYouCount,
  nextItem,
  openRow,
  placeOf,
} from "./inbox-page-parts.tsx";
import { countDetail, inboxRow, lateCount, withActionRoom } from "./inbox-row.tsx";
import type { InboxViewProps } from "./inbox-view-props.ts";
import { ItemHeader, openHeading } from "./item-header.tsx";
import { kitMotion, useGlidingState } from "./list-motion.ts";
import { failureReason, isSignedOut, loadFailed, openItemWords, StaleLine } from "./load-lines.tsx";
import { needsYouListed } from "./needs-you-listed.ts";
import { NothingOpen } from "./nothing-open.tsx";
import { NoticesSection } from "./notices-section.tsx";
import { OpenCard } from "./open-card.tsx";
import { type InboxPart, inList, inPane, type OpenSlot, rowsInList } from "./open-slot.ts";
import { ProposalsElsewhere } from "./proposals-elsewhere.tsx";
import { itemMark } from "./row-marks.tsx";
import { useActionChecks } from "./use-action-checks.ts";
import { useAgentItems } from "./use-agent-items.tsx";
import { useCloseItem } from "./use-close-item.tsx";
import { useItemSteps } from "./use-item-steps.ts";
import { useCheckAgain, useInboxOpen, useOnePane } from "./use-opened.tsx";
import { usePlanAccount } from "./use-plan-account.tsx";
import { useProjectFilter } from "./use-project-filter.tsx";
import { readRow, useReadMarks } from "./use-read-marks.ts";
import { useRequestPane } from "./use-request-pane.tsx";
import { useRunFacts } from "./use-run-facts.ts";
import { useRunReview } from "./use-run-review.ts";
import { useSentRequestCard } from "./use-sent-request-card.ts";
import { useSettleLeftOver } from "./use-settle-left-over.ts";
import { windowOpeners } from "./window-openers.ts";
import { useTrustReview } from "./workspace-trust.ts";

/**
 * The pull-up for the view under a one-pane list, only over the list's short line: nothing waiting
 * can still list rows (a Fixed setup row, an agent's card sent back), and it never goes over a row.
 * Past the kit EmptyState's 32px under that line and the view's own 24px (first-run's `p-6`), the
 * view sits 8px under the line and the two read as one (HAL-22735). An empty class rather than none
 * keeps the view's box, so a row coming or going doesn't remount the view and lose its state.
 */
function underShortLineOf(loaded: boolean, rows: number): string {
  return loaded && rows === 0 ? "-mt-12" : "";
}

/** Props for {@link InboxOf}. */
interface InboxOfProps extends PlaceViewProps {
  /** In the Inbox's own window: its list on the window's frame (`inbox.framed-sidebar`). */
  readonly framed?: boolean;
  readonly slot?: OpenSlot;
  readonly part?: InboxPart;
}

/** The open workspace's Inbox, from `InboxService`: the whole of it, or one `part`. */
function InboxOf({ context, framed, slot, part }: InboxOfProps) {
  const inbox = context.services.get(InboxService);
  const view = context.services.get(InboxViewStateService);
  const appNotices = context.services.find(InboxNoticesService);
  // The merge keeps one identity per source pair, so the section doesn't reload on every render.
  const notices = useMemo(
    () => mergeNotices(appNotices, inbox.extraNotices),
    [appNotices, inbox.extraNotices],
  );
  const runs = context.services.find(RunsListService);
  const runFacts = useRunFacts(runs, inbox);
  const trust = useTrustReview(context);
  const planAccount = usePlanAccount(context.services.find(AccountMenuHostService));
  // Effects run children first, so the view below already listens for the item this opens. The
  // list in the window's list column leaves a run's request to the page beside it.
  useRunReview(inbox, view, inPane(part, runs));
  return (
    <ApprovalKeyProvider services={context.services}>
      <InboxView
        inbox={inbox}
        view={view}
        framed={framed}
        served={context.host !== undefined && context.host !== "desktop-app"}
        slot={slot}
        part={part}
        runs={runs}
        runFacts={runFacts}
        words={engineWordsOf(context)}
        announce={(line) => context.announcer.announce(line)}
        requests={context.services.find(InboxRequestsService)}
        proposals={context.services.find(ProposalDecisionsService)}
        {...agentServicesOf(context)}
        notices={notices}
        trust={trust}
        planAccount={planAccount}
        {...windowOpeners(context)}
      />
    </ApprovalKeyProvider>
  );
}

/**
 * The Inbox place's page. While the window draws the list in its list column (`listInFrame`), the
 * page is the open item alone (`inbox.list-column`); else it draws the list itself.
 */
export function InboxPage(props: PlaceListPageProps) {
  return (
    <InboxOf
      context={props.context}
      slot={props}
      {...(props.listInFrame && { part: "pane" as const })}
    />
  );
}

/**
 * The Inbox's list in the window's list column (`inbox.list-column`): "Inbox", Needs you, Notices
 * and Done. What a row opens shows in the page beside it.
 */
export function InboxListColumn(props: PlaceSlotProps) {
  return <InboxOf context={props.context} slot={props} part="list" />;
}

/** The Inbox's own window, Halonic Inbox: the Inbox, framed (`inbox.framed-sidebar`). */
export function InboxWindow({ context }: PlaceViewProps) {
  return <InboxOf context={context} framed />;
}

/**
 * The Inbox (flow-inbox 3.1, UX checklist 2.1, 2.3, 2.9 and 2.10): "Inbox", then Needs you, a
 * grid of what waits for you, setup items first, then newest first, with its count in the heading
 * ("Needs you, 2 waiting, 1 new"), beside the open item's card. Nothing is open at first, unless Home's Needs you asked
 * for an item (`InboxViewState.requestOpen`) or a run's **Review in Inbox** for what the run waits on. Enter or a click opens a
 * row's card, which takes focus; once decided, the card stays, with **Next** to the next item.
 *
 * A setup item opens its source's view (`SetupPane`); **Not now** and Escape close it and put
 * focus back on its row.
 *
 * On a phone (HAL-8778, phone layout 5) the list is the whole page, and an open item replaces it
 * as a page with **Back to Inbox** and, for an item that waits, where it is among them ("1 of 4",
 * HAL-11945 Q12); the top bar already says "Inbox", so the page's own heading is for screen
 * readers only. The served page's own window has no top bar, so there it runs edge to edge and
 * keeps its visible heading (`shell.phone-shortcut`). A window narrower than 900px (`useNarrow`,
 * such as 200 % zoom on a laptop) shows one pane at a time in the same way, with **Back to Inbox**
 * and the request sheet, but keeps the list's visible heading, since it has no phone top bar
 * (HAL-17822).
 *
 * With no card open, the right pane is the request form when the workspace has a workflow with a
 * `start:` block (`InboxRequests`), and **New request** in the header brings it back.
 *
 * Notices (`InboxNotices`) follow Needs you as flat rows with **Open run** and **×**, then the
 * collapsed **Done** heading of settled run proposals (HAL-11945 Q10).
 *
 * While the window draws the list in its list column (`part`, `inbox.list-column`), the view is
 * drawn twice: the list there and the open item in the page. They share what's open through `slot`,
 * and what happens once, such as a line read out, is left to one of them.
 *
 * Not here yet: the notices' new dot (HAL-1305).
 */
export function InboxView({
  inbox,
  view: givenView,
  framed = false,
  served = false,
  now = () => new Date(),
  words = engineWords["desktop-app"],
  requests,
  notices,
  proposals,
  openNewConnector,
  openBudget,
  openRun,
  trust,
  openPage,
  runFacts,
  runs,
  announce,
  agentMessaging,
  actionCatalog = emptyActionCatalog,
  requesterPolicy = defaultRequesterPolicy,
  actionSteps = desktopOnlyActionSteps,
  serviceSignIn,
  agentConnections,
  serverSession,
  motion = kitMotion,
  planAccount,
  slot,
  part,
}: InboxViewProps) {
  const subscribe = useCallback((listener: () => void) => inbox.subscribe(listener), [inbox]);
  const read = useCallback(() => inbox.state, [inbox]);
  const list = useRef<HTMLDivElement>(null);
  const state = useGlidingState(subscribe, read, list, motion);
  const opened = useInboxOpen(inbox, givenView, state, slot, part);
  const { open, focus, openItem, openAt } = opened.own;
  const checks = useActionChecks({
    catalog: actionCatalog,
    policy: requesterPolicy,
    steps: actionSteps,
    connections: agentConnections,
    serverSession,
    serviceSignIn,
  });
  // The list says how a row ended, so the page beside the window's list column doesn't too.
  const settle = { list, motion, announce: inList(part, announce) };
  const agent = useAgentItems(agentMessaging, checks, settle, opened.agent);
  const closeAgent = agent.close;
  const listed = needsYouListed(state.items, state.decided, open, openAt.current);
  const project = useProjectFilter(agent.waitingItems, listed.filter(waits).length);
  const retry = () => void inbox.refresh();
  useSettleLeftOver(rowsInList(part, state.leftOver), proposals, retry);
  useCheckAgain(inbox, part);
  const needsYouHeading = useRef<HTMLHeadingElement>(null);
  const failedFirst = !state.loaded && state.error !== undefined;
  const phone = usePresentation() === "phone";
  const { ownFrame, edgeToEdge, titleHidden } = frameLookOf(framed, served, phone);
  // A phone or a narrow window: one pane at a time, the list or the open item (HAL-17822).
  const onePane = useOnePane(part, phone);
  // An agent's card takes the pane as the Inbox's own items do (a11y IN1, HAL-18073).
  const anyOpen = open !== null || agent.openKey !== undefined;
  const itemPage = onePane && anyOpen;
  const requestSheetOpen = useRef(false);
  const itemPane = useRef<HTMLDivElement>(null);
  const listPane = useRef<HTMLDivElement>(null);
  // One pane at a time: the pane that comes slides in from where you went (motion 2).
  const paneMotion = (pane: HTMLElement | null, render: () => void, way: "in" | "back") => {
    if (onePane && pane !== null) void motion.swap(pane, render, way);
    else render();
  };
  const waitingOrder = [
    ...state.items.filter(waits).map((item) => ({ ...readRow(item), items: 1 })),
    ...agent.order,
  ];
  const { close, closeAnswered, afterClose, afterCloseRoot, dropAfterClose } = useCloseItem({
    list,
    needsYouHeading,
    anyOpen,
    waiting: waitingOrder.length,
    empty: () => {
      openItem(null);
      closeAgent();
    },
    slideBack: (render) => paneMotion(listPane.current, render, "back"),
  });
  // One pane at a time has no item pane while nothing is open: afterClose goes under the list.
  const listAfterClose = onePane ? afterClose : undefined;
  const paneAfterClose = onePane ? undefined : afterClose;
  const rows = [
    ...project
      .own(listed)
      .map((item) => ({ ...inboxRow(item, now(), runFacts), ...itemMark(item) })),
    ...agent.rows(now(), project.filter),
  ];
  // Opening an item marks it read; an agent's row, each of its cards (`inbox.read-marks`).
  const reading = useReadMarks(inbox.readMarks, open, agent.openItemKeys);
  const openKey = open?.key ?? agent.openKey;
  const openWaiting = waitingOrder.find((row) => row.key === openKey);
  const sentCard = useSentRequestCard({
    items: state.items,
    openItem,
    sheetOpen: requestSheetOpen,
    announce,
  });
  const place = placeOf(openKey, waitingOrder);
  // Drawn twice, J and K still step once: the second view skips a key the first one handled.
  const steps = useItemSteps(waitingOrder, openKey, (key) => openRow(key, agent, listed, openItem));
  const answer = open === null ? undefined : inbox.answerOf(open.key);
  const heading = openHeading(open, place !== null, agent.heading, now(), runFacts, answer);
  const request = useRequestPane({
    view: opened.view,
    requests,
    phone: onePane,
    list,
    closeItem: () => {
      openItem(null);
      dropAfterClose();
    },
    words,
    openRun,
    openBudget,
    onStarted: sentCard.watch,
    sheetOpen: requestSheetOpen,
    cardOpen: open !== null,
    focusCard: () => itemPane.current?.querySelector<HTMLElement>("section h2[tabindex]")?.focus(),
    runs,
    hasForm: part !== "list",
  });

  return (
    <InboxPanes
      framed={framed}
      edgeToEdge={edgeToEdge}
      part={part}
      sheet={request.sheet}
      list={
        <div
          ref={listPane}
          data-pane="list"
          className={listClassOf(part, onePane, itemPage, ownFrame)}
        >
          <ListHeader
            titleHidden={titleHidden}
            onePane={onePane}
            newRequest={request.newRequest}
            apart={part === "list"}
          />
          <StaleLine
            error={state.loaded ? state.error : undefined}
            source={state.failedSource}
            words={words}
            age={{ updatedAt: state.updatedAt, now }}
            phone={phone}
            onRetry={() => inbox.refresh()}
          />
          {agent.lines(now())}
          {project.chips}
          <div ref={list} data-inbox-rows="" className={listScrollClass(ownFrame)}>
            {failedFirst ? (
              <EmptyState
                tone="error"
                align="start"
                title={loadFailed}
                description={failureReason(state.error, words)}
                action={{ label: "Try again", onClick: retry }}
              />
            ) : (
              <List
                heading={{
                  name: "Needs you",
                  headingRef: needsYouHeading,
                  ...countDetail(
                    needsYouCount(waitingOrder),
                    lateCount(state.items, agent.waitingItems, now()),
                    reading.newCount(waitingOrder),
                  ),
                }}
                rows={reading
                  .mark(rows, [...waitingOrder, ...listed.map(readRow)], openKey)
                  .map(withActionRoom)}
                onOpen={(key) =>
                  paneMotion(
                    itemPane.current,
                    () => flushSync(() => openRow(key, agent, listed, openItem)),
                    "in",
                  )
                }
                {...currentRow(openKey)}
                // The Messenger's plain rows (`inbox.plain-rows`); still a grid: the arrows work.
                plain
                empty={listEmptyOf(phone, listAfterClose !== undefined)}
                // The loading skeleton's heading takes no headingRef, so a last-notice dismiss
                // during a refresh can't move focus to it. Known and accepted.
                loading={!state.loaded}
                // Loading rows with the sidebar's 48px picture: nothing moves
                // (`kit.plain-row-size`).
                skeleton={{ leading: "avatar" }}
                loadingLabel="Loading the Inbox"
                onRetry={retry}
              />
            )}
            <AfterClose
              view={listAfterClose}
              openItem={openPage}
              root={afterCloseRoot}
              className={underShortLineOf(state.loaded, rows.length)}
            />
            {agent.settlers}
            {state.loaded && !failedFirst && proposals === undefined && inbox.proposalsElsewhere ? (
              <ProposalsElsewhere />
            ) : null}
            {failedFirst ? null : (
              <>
                <NoticesSection
                  source={notices}
                  openRun={openRun}
                  openBudget={openBudget}
                  onEmptied={() => needsYouHeading.current?.focus()}
                  announce={announce}
                  words={words}
                />
                <DoneSection
                  done={state.done}
                  current={open?.key}
                  onOpen={openItem}
                  error={state.doneError}
                  words={words}
                  onRetry={retry}
                />
              </>
            )}
          </div>
        </div>
      }
      item={
        <div ref={itemPane} data-pane="item" className={itemPaneClass(onePane, anyOpen, ownFrame)}>
          {heading === undefined ? null : (
            <ItemHeader
              heading={heading}
              back={onePane}
              place={place}
              steps={steps}
              close={close}
              markUnread={() => reading.markUnread(close, openWaiting)}
            />
          )}
          {/* Fills the pane under the header: a card's body scrolls with its answers in sight. */}
          <div className="mx-auto flex min-h-0 w-full max-w-190 flex-1 flex-col short:min-h-auto">
            {open === null ? (
              agent.card(
                now,
                <AfterClose view={paneAfterClose} openItem={openPage} root={afterCloseRoot}>
                  <NothingOpen loaded={state.loaded} waiting={state.items.length}>
                    {request.form}
                  </NothingOpen>
                </AfterClose>,
              )
            ) : (
              <OpenCard
                key={open.key}
                item={open}
                inbox={inbox}
                view={opened.view}
                next={nextItem(state.items, open, openAt.current, openItem)}
                items={state.items}
                focus={focus}
                openNewConnector={openNewConnector}
                proposals={proposals}
                openRun={openRun}
                trust={trust}
                openPage={openPage}
                runFacts={runFacts}
                runsSource={runs?.source}
                planAccount={planAccount}
                announce={announce}
                now={now}
                answering={state.error === undefined}
                signedOut={isSignedOut(state.error)}
                words={openItemWords(state.error, words)}
                close={close}
                closeAnswered={closeAnswered}
              />
            )}
          </div>
        </div>
      }
    />
  );
}
