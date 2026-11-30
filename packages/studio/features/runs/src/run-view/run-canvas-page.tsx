import { shortRunId } from "@halonicjs/app";
import { type RunEvent, type RunSummary, summarize } from "@halonicjs/events";
import { usePresentation } from "@halonicjs/studio-kit";
import { type EngineWords, engineWordsOf, type ItemViewProps } from "@halonicjs/studio-shell";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { SourcedRun } from "../api.ts";
import { RefreshFailedLine } from "../load-failure.tsx";
import { runPageWords } from "../run-words.ts";
import { useRunLog } from "./every-step.tsx";
import { entryIdOfStep, everyStep, type StepEntry } from "./every-step-model.ts";
import { useFailedChild } from "./failed-child.ts";
import { useHasVersions } from "./has-versions.ts";
import { bannerOffersRunAgain, failedBannerShows, PageBanner } from "./page-banner.tsx";
import { pageContext } from "./page-context.ts";
import { type RunAgain, useRunAgain } from "./run-again.ts";
import { RunAgainFailed } from "./run-again-failed.tsx";
import { DockedCard } from "./run-canvas-card.tsx";
import { canvasRowOf, needsYouBanner, stepIdOfEntry } from "./run-canvas-model.ts";
import { NeedsYouStrip, RunCanvasHeader } from "./run-canvas-parts.tsx";
import { type RunCanvasHost, RunCanvasService } from "./run-canvas-service.tsx";
import { useCloseRun } from "./run-layout.tsx";
import { RunNotShown, useRunGone } from "./run-not-shown.tsx";
import { type RunPageContext, runHeader } from "./run-page-model.ts";
import type { RunViewProps } from "./run-page-props.ts";
import { DamagedLogBanner, useOpenEntry } from "./run-page-shared.tsx";
import { StepPanel } from "./step-panel.tsx";
import { useRunChanges } from "./use-run-changes.ts";

/**
 * The canvas a run shows on, where it may (`runs.run-canvas`): in the Runs page's content pane
 * beside the list, on a desktop, where the Workflows feature gives one. `undefined` elsewhere: a
 * run's own tab, one pane with **Back to Runs**, a phone, or a window without Workflows. A pane
 * narrower than 720px still keeps the run page: `RunCanvasOrPage` measures that.
 */
export function useRunCanvas(context: ItemViewProps["context"]): RunCanvasHost | undefined {
  const beside = useCloseRun() !== undefined;
  const phone = usePresentation() === "phone";
  const canvas = context.services.find(RunCanvasService);
  return beside && !phone ? canvas : undefined;
}

/**
 * A block of lines or banners between the header and the canvas: 12px above and below and a
 * hairline under it, as the strip has, so a banner never lies on the canvas. Nothing when empty.
 */
const bannerBlock = "flex flex-col gap-3 border-b border-border px-4 py-3 empty:hidden";

/** Props for {@link RunCanvasView}: the run page's, and the canvas to draw the run on. */
export type RunCanvasViewProps = RunViewProps & { readonly canvas: RunCanvasHost };

/**
 * An open run on its workflow's canvas (`runs.run-canvas`): the content-pane header, the
 * needs-you strip or the run page's banner, then the canvas beside the docked card with Every
 * step and Details. A step's events open in the step panel in the card's place. It reads the run
 * as the run page does, so it updates in place, and says the same while the run isn't there.
 */
export function RunCanvasView(props: RunCanvasViewProps) {
  const { list, runId, now = () => new Date(), engine = engineWordsOf({}) } = props;
  const shown = useShownRun(props, now, engine);
  const { run, state, log } = shown;
  if (run === undefined) {
    return (
      <RunNotShown
        runId={runId}
        gone={shown.gone}
        error={state.error}
        phone={false}
        engine={engine}
        page={shown.page}
        retry={() => void list.refresh()}
        goToRuns={props.goToRuns}
      />
    );
  }
  const context = pageContext(list, state.runs, run, now());
  const summary = log === undefined ? run.summary : (summarize(log) ?? run.summary);
  const entries =
    log === undefined
      ? []
      : everyStep(log, summary, context.workflow, context.now, false, context.providerName);
  const inBanner = bannerOffersRunAgain(run, context, log, entries, {
    asksTrust: true,
    phone: false,
    failedChild: shown.failedChild,
    reviewInInbox: props.reviewInInbox,
    openRun: props.openRun,
  });
  const runAgain = inBanner ? undefined : shown.runAgain;
  const { catchUpLine } = runHeader(run, context);
  // Run again, in the header or in the failed banner, takes focus once Review has trusted the
  // workspace, as on the run page: the sentence that held focus goes away.
  const focusRunAgain = () =>
    [...(shown.page.current?.querySelectorAll("button") ?? [])]
      .find((button) => button.textContent === runPageWords.runAgain)
      ?.focus();
  return (
    <div ref={shown.page} className="flex h-full min-h-0 w-full flex-col">
      {/* The page's heading, for screen readers and for focus when a status change takes the
          focused control: the header's title is the workflow's, an `h2` like every pane's. */}
      <h1 className="sr-only">{runPageWords.title(shortRunId(run.summary.id))}</h1>
      <RunCanvasHeader run={run} context={context} runAgain={runAgain} />
      <div className={bannerBlock}>
        {catchUpLine === undefined ? null : (
          <p className="text-small text-fg-muted">{catchUpLine}</p>
        )}
        <RunAgainFailed runAgain={shown.runAgain} engine={engine} onTrusted={focusRunAgain} />
        {state.error === undefined ? null : (
          <RefreshFailedLine
            what={runPageWords.refreshFailed(shortRunId(run.summary.id))}
            error={state.error}
            engine={engine}
          />
        )}
      </div>
      <CanvasBanner props={props} shown={shown} run={run} context={context} entries={entries} />
      <CanvasBody
        props={props}
        shown={shown}
        run={run}
        context={context}
        summary={summary}
        entries={entries}
        engine={engine}
      />
    </div>
  );
}

/** What the canvas view reads of its run, as the run page reads it. */
function useShownRun(props: RunCanvasViewProps, now: () => Date, engine: EngineWords) {
  const { list, runId, runStart, openRun, announce, announceState } = props;
  const subscribe = useCallback((listener: () => void) => list.subscribe(listener), [list]);
  const state = useSyncExternalStore(subscribe, () => list.state);
  const run = state.runs.find((candidate) => candidate.summary.id === runId);
  const logRead = useRunLog(list.source, runId, run?.summary.lastSeq ?? 0, state);
  const log = logRead.events;
  const [openEntry, setOpenEntry] = useOpenEntry(runId, props.step, props.asked, log, run?.summary);
  useEffect(() => list.noteOpened(runId), [list, runId]);
  return {
    state,
    run,
    logRead,
    log,
    openEntry,
    setOpenEntry,
    gone: useRunGone(list, runId, state.loaded && run === undefined),
    failedChild: useFailedChild(list, run, log, state, now),
    runAgain: useRunAgain(runStart, run, log, openRun, engine, announce) as RunAgain | undefined,
    page: useRunChanges(
      run,
      log,
      (one) => pageContext(list, state.runs, one, now()),
      announceState,
    ),
    hasVersions: useHasVersions(props.versionHistory),
  };
}

/** What {@link useShownRun} gives the view's parts. */
type ShownRun = ReturnType<typeof useShownRun>;

/** The parts' common props: the view's own, what it read, and the run it found. */
interface PartProps {
  readonly props: RunCanvasViewProps;
  readonly shown: ShownRun;
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  readonly entries: readonly StepEntry[];
}

/**
 * The strip of a run that waits on the person, else the run page's banner; under either, the
 * banner of a damaged log.
 */
function CanvasBanner({ props, shown, run, context, entries }: PartProps) {
  const strip = needsYouBanner(run, context);
  if (strip !== undefined) {
    return (
      <>
        <NeedsYouStrip banner={strip} reviewInInbox={props.reviewInInbox} />
        <div className={bannerBlock}>
          <DamagedLogBanner line={shown.logRead.damagedLine} />
        </div>
      </>
    );
  }
  const failed = failedBannerShows(run, context, shown.log, entries, {
    asksTrust: true,
    phone: false,
    failedChild: shown.failedChild,
  });
  const banner = (
    <PageBanner
      run={run}
      context={context}
      log={shown.log}
      entries={entries}
      reviewInInbox={props.reviewInInbox}
      openRun={props.openRun}
      instructionTrust={{ host: props.instructionTrust }}
      sandboxStartCheck={props.sandboxStartCheck}
      announce={props.announce}
      runAgain={shown.runAgain}
      openModels={props.openModels}
      openBudget={props.openBudget}
      phone={false}
      onSeeStep={shown.setOpenEntry}
      failedChild={shown.failedChild}
      strip
    />
  );
  // A failed run's banner is a strip across the pane, as a waiting run's is (HAL-22134).
  return (
    <>
      {failed ? banner : null}
      <div className={bannerBlock}>
        {failed ? null : banner}
        <DamagedLogBanner line={shown.logRead.damagedLine} />
      </div>
    </>
  );
}

/**
 * The canvas, with the step open in Every step picked on it, beside the docked card or, while a
 * step is open, its step panel. Picking a step's card on the canvas opens its events. The card
 * stays mounted under the panel, so closing the panel gives focus back to the row or the canvas
 * card that opened it (the kit's `SidePanel` goes back to what had focus before it opened).
 */
function CanvasBody({
  props,
  shown,
  run,
  context,
  summary,
  entries,
  engine,
}: PartProps & { readonly summary: RunSummary; readonly engine: EngineWords }) {
  const { list } = props;
  const log: readonly RunEvent[] | undefined = shown.log;
  const open = entries.find((entry) => entry.id === shown.openEntry);
  const stepOpen = open !== undefined && log !== undefined;
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        {props.canvas.render({
          row: canvasRowOf(run, context),
          run,
          selectedStepId: log === undefined ? undefined : stepIdOfEntry(log, summary, open?.id),
          onStep: (stepId) =>
            shown.setOpenEntry(log === undefined ? undefined : entryIdOfStep(log, summary, stepId)),
        })}
      </div>
      <DockedCard
        run={run}
        context={context}
        list={list}
        logRead={shown.logRead}
        entries={entries}
        hasVersions={shown.hasVersions}
        engine={engine}
        onOpenEntry={shown.setOpenEntry}
        hidden={stepOpen}
      />
      {open === undefined || log === undefined ? null : (
        <StepPanel
          key={open.id}
          entry={open}
          log={log}
          workflowName={(id) => list.source.workflow(run.summary.hubId, id)?.name ?? id}
          openRun={props.openRun}
          openPlugin={props.openPlugin}
          phone={false}
          inCanvas
          live={run.summary.endedAt === null}
          onClose={() => shown.setOpenEntry(undefined)}
        />
      )}
    </div>
  );
}
