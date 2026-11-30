import { type RunEvent, summarize } from "@halonicjs/events";
import { usePresentation } from "@halonicjs/studio-kit";
import { type EngineWords, engineWordsOf, type ItemViewProps } from "@halonicjs/studio-shell";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RunFileSaveHost, SourcedRun } from "../api.ts";
import type { RunsList } from "../runs-list.ts";
import { Details, type DetailsProps, DetailsRow } from "./details.tsx";
import { detailRows } from "./details-model.ts";
import { EveryStep, useRunLog } from "./every-step.tsx";
import { everyStep, type StepEntry } from "./every-step-model.ts";
import { useFailedChild } from "./failed-child.ts";
import { useHasVersions } from "./has-versions.ts";
import { bannerOffersRunAgain, PageBanner } from "./page-banner.tsx";
import { pageContext } from "./page-context.ts";
import { AgentSays, Receipt } from "./receipt.tsx";
import {
  agentSays,
  approvalLines,
  itemLines,
  messageLines,
  modelLines,
  readLines,
  savedFiles,
  summaryLine,
} from "./receipt-model.ts";
import { useRunAgain } from "./run-again.ts";
import { RunCanvasView, type RunCanvasViewProps, useRunCanvas } from "./run-canvas-page.tsx";
import { rejectedAfterAgentSaid, runEnding } from "./run-ending.ts";
import { LogUnread, RunLayout } from "./run-layout.tsx";
import { RunNotShown, useRunGone } from "./run-not-shown.tsx";
import type { RunPageContext } from "./run-page-model.ts";
import { type RunViewProps, runViewPropsOf } from "./run-page-props.ts";
import { DamagedLogBanner, routineOf, startedVersion, useOpenEntry } from "./run-page-shared.tsx";
import { RunWaitingLine } from "./run-waiting-line.tsx";
import { slowStepDueAt } from "./slow-step.ts";
import { StepPanel } from "./step-panel.tsx";
import { type ElementWidth, useElementWidth } from "./use-element-width.tsx";
import { useRunChanges } from "./use-run-changes.ts";

/**
 * The `run` item kind's page: one run of the open workspace, from `RunsListService`. It is also
 * the Runs page's content pane (`runs.list-column`), which has no item sections to give it. Beside
 * the list, where Workflows gives the canvas and the pane is at least 720px wide, the run shows on
 * it (`runs.run-canvas`); a narrower pane, its own tab, one pane and a phone keep the run page.
 */
export function RunPage(props: Pick<ItemViewProps, "item" | "context" | "step" | "asked">) {
  const viewProps = runViewPropsOf(props);
  const canvas = useRunCanvas(props.context);
  return canvas === undefined ? (
    <RunView {...viewProps} />
  ) : (
    <RunCanvasOrPage {...viewProps} canvas={canvas} />
  );
}

/**
 * The narrowest content pane the canvas shows in: below it the canvas beside the 360px card would
 * be narrower than the card, too narrow to read a step (Noah's look check of #7212).
 */
export const narrowestCanvasPane = 720;

/**
 * The run on its canvas, or on the run page while the content pane is narrower than
 * {@link narrowestCanvasPane}. It measures the pane itself, so the switch follows the window and
 * the list column's edge. Nothing shows until the first measure, so a narrow pane never starts the
 * canvas view's reads only to drop them; where nothing can measure, the canvas shows.
 */
export function RunCanvasOrPage(props: RunCanvasViewProps) {
  const pane = useRef<HTMLDivElement>(null);
  const width = useElementWidth(pane);
  const narrow = typeof width === "number" && width < narrowestCanvasPane;
  return (
    <div ref={pane} className={narrow ? "w-full" : "flex h-full min-h-0 w-full flex-col"}>
      {paneView(width, narrow, props)}
    </div>
  );
}

/** What the pane draws once measured: nothing before, the run page when narrow, else the canvas. */
function paneView(width: ElementWidth, narrow: boolean, props: RunCanvasViewProps) {
  if (width === undefined) return null;
  return narrow ? <RunView {...props} /> : <RunCanvasView {...props} />;
}

/**
 * The run page (checklist part 1, 1.5, 1.6 and 1.8): the
 * header, then a banner only when the run needs attention. It reads the same
 * runs as the Runs list, so it updates in place as the run moves on (R14,
 * D1), and keeps what it showed when a later load fails (R18).
 *
 * Under them, Every step, from the run's log.
 *
 * Above them, the receipt, then what the agent says it did in its dashed frame.
 *
 * **Run again** starts a new run of the same workflow with the same input and opens it. It is the
 * last button of a failed banner that has no button of its own, and otherwise in the header of an
 * ended real run; never both.
 *
 * Not here yet: the header's ⋮.
 *
 * On a phone (1.15) it is one column: the heading is for screen readers (the top bar says "Run
 * #42"), Details is one row that opens a sheet, and a step's events fill the screen with Back.
 * Not on the phone yet: the ⋮, the 48px link rows in the header, and the receipt's **Show each
 * call** sheet.
 */
export function RunView({
  list,
  runId,
  step,
  asked,
  instructionTrust,
  sandboxStartCheck,
  announce,
  announceState,
  runStart,
  versionHistory,
  fileSave,
  openModels,
  openBudget,
  goToRuns,
  reviewInInbox,
  openRun,
  openFile,
  openPlugin,
  checkThisComputer,
  now = () => new Date(),
  engine = engineWordsOf({}),
}: RunViewProps) {
  const phone = usePresentation() === "phone";
  const subscribe = useCallback((listener: () => void) => list.subscribe(listener), [list]);
  const state = useSyncExternalStore(subscribe, () => list.state);
  const run = state.runs.find((candidate) => candidate.summary.id === runId);
  const logRead = useRunLog(list.source, runId, run?.summary.lastSeq ?? 0, state);
  const gone = useRunGone(list, runId, state.loaded && run === undefined);
  const log = logRead.events;
  const failedChild = useFailedChild(list, run, log, state, now);
  const [openEntry, setOpenEntry] = useOpenEntry(runId, step, asked, log, run?.summary);
  useRedrawWhenSlow(log, run?.summary.status === "running", now);
  useEffect(() => list.noteOpened(runId), [list, runId]);
  const retry = () => void list.refresh();
  const runAgain = useRunAgain(runStart, run, log, openRun, engine, announce);
  const page = useRunChanges(
    run,
    log,
    (shown) => pageContext(list, state.runs, shown, now()),
    announceState,
  );
  const hasVersions = useHasVersions(versionHistory);

  if (run !== undefined) {
    const context = pageContext(list, state.runs, run, now());
    // The log's own summary, so each step's end agrees with the log it came from.
    const entries =
      log === undefined
        ? []
        : everyStep(
            log,
            summarize(log) ?? run.summary,
            context.workflow,
            context.now,
            phone,
            context.providerName,
          );
    const open = entries.find((entry) => entry.id === openEntry);
    return (
      <div ref={page} className="flex min-h-full w-full items-start">
        <RunLayout
          run={run}
          context={context}
          refreshError={state.error}
          engine={engine}
          phone={phone}
          runAgain={runAgain}
          runAgainInBanner={bannerOffersRunAgain(run, context, log, entries, {
            asksTrust: true,
            phone,
            failedChild,
            reviewInInbox,
            openRun,
          })}
        >
          <PageBanner
            run={run}
            context={context}
            log={log}
            entries={entries}
            reviewInInbox={reviewInInbox}
            openRun={openRun}
            instructionTrust={{ host: instructionTrust }}
            sandboxStartCheck={sandboxStartCheck}
            announce={announce}
            runAgain={runAgain}
            openModels={openModels}
            openBudget={openBudget}
            phone={phone}
            onSeeStep={setOpenEntry}
            failedChild={failedChild}
          />
          <DamagedLogBanner line={logRead.damagedLine} />
          <div
            className={
              phone
                ? "flex flex-col gap-4"
                : "grid items-start gap-6 wide:grid-cols-[minmax(0,1fr)_16rem]"
            }
          >
            <div className="flex min-w-0 flex-col gap-4">
              <RunWaitingLine
                log={log}
                running={run.summary.status === "running"}
                phone={phone}
                somethingWrong={checkThisComputer}
                providerName={context.providerName}
                now={now}
              />
              <ReceiptAndSteps
                run={run}
                context={context}
                log={log}
                logRead={logRead}
                engine={engine}
                entries={entries}
                openFile={openFile}
                fileSave={fileSave}
                openEntry={open?.id}
                onOpenEntry={setOpenEntry}
              />
            </div>
            <RunDetails
              phone={phone}
              rows={detailRows(run, context, routineOf(list, run))}
              version={startedVersion(log)}
              logRead={log !== undefined}
              hasVersions={hasVersions}
              runId={run.summary.id}
              now={context.now}
            />
          </div>
        </RunLayout>
        {open === undefined || log === undefined ? null : (
          // A new key for each entry, so its panel takes focus as it opens.
          <StepPanel
            key={open.id}
            entry={open}
            log={log}
            workflowName={(workflowId) => workflowName(list, run, workflowId)}
            openRun={openRun}
            openPlugin={openPlugin}
            phone={phone}
            live={run.summary.endedAt === null}
            onClose={() => setOpenEntry(undefined)}
          />
        )}
      </div>
    );
  }
  return (
    <RunNotShown
      runId={runId}
      gone={gone}
      error={state.error}
      phone={phone}
      engine={engine}
      page={page}
      retry={retry}
      goToRuns={goToRuns}
    />
  );
}

/** The receipt and Every step, or what stands in their place while the log isn't read. */
function ReceiptAndSteps({
  run,
  context,
  log,
  logRead,
  engine,
  entries,
  openFile,
  fileSave,
  openEntry,
  onOpenEntry,
}: {
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  readonly log: readonly RunEvent[] | undefined;
  readonly logRead: ReturnType<typeof useRunLog>;
  readonly engine: EngineWords;
  readonly entries: readonly StepEntry[];
  readonly openFile: ((name: string) => void) | undefined;
  readonly fileSave: RunFileSaveHost | undefined;
  readonly openEntry: string | undefined;
  readonly onOpenEntry: (entryId: string | undefined) => void;
}) {
  if (log === undefined) {
    return <LogUnread failure={logRead.failure} retry={logRead.retry} engine={engine} />;
  }
  const said = agentSays(log);
  return (
    <>
      <Receipt
        summary={summaryLine(run, log, context)}
        ending={runEnding(run.summary, context.workflow)}
        approvals={approvalLines(log)}
        items={itemLines(log)}
        files={savedFiles(log)}
        openFile={openFile}
        saveFile={fileSave && { runId: run.summary.id, save: fileSave.save }}
        messages={messageLines(log)}
        reads={readLines(log)}
        models={modelLines(log, run.summary, context.currency)}
      />
      {said === undefined ? null : (
        <AgentSays text={said} rejectedBy={rejectedAfterAgentSaid(log)} />
      )}
      <EveryStep log={log} entries={entries} openEntry={openEntry} onOpenEntry={onOpenEntry} />
    </>
  );
}

/** Details beside the page on the desktop, one row that opens a sheet on a phone. */
function RunDetails({ phone, ...details }: DetailsProps & { readonly phone: boolean }) {
  return phone ? <DetailsRow {...details} /> : <Details {...details} />;
}

/**
 * Draws the page again at the moment the log's last event turns 2 seconds old, so a step that
 * waits gets its line (F3) although nothing new was written. A new event moves the moment on.
 */
function useRedrawWhenSlow(
  log: readonly RunEvent[] | undefined,
  running: boolean,
  now: () => Date,
) {
  const [, redraw] = useState(0);
  const due = running && log !== undefined ? slowStepDueAt(log) : undefined;
  const dueTime = due?.getTime();
  useEffect(() => {
    if (dueTime === undefined) return;
    const wait = dueTime - now().getTime();
    if (wait <= 0) return;
    const timer = setTimeout(() => redraw((count) => count + 1), wait);
    return () => clearTimeout(timer);
  }, [dueTime, now]);
}

/** What a workflow of the run's workspace is called, by its id; its id when it isn't loaded. */
function workflowName(list: RunsList, run: SourcedRun, workflowId: string): string {
  return list.source.workflow(run.summary.hubId, workflowId)?.name ?? workflowId;
}
