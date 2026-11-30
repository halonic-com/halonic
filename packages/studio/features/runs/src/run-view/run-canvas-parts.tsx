import { Button, ContentHeader, RefreshIcon, StatusChip } from "@halonicjs/studio-kit";
import { useId } from "react";
import type { SourcedRun } from "../api.ts";
import { WorkflowTile } from "../app/run-tile.tsx";
import { runPageWords } from "../run-words.ts";
import { PauseGlyph } from "./every-step.tsx";
import type { RunAgain } from "./run-again.ts";
import { canvasHeaderLine, canvasRowOf } from "./run-canvas-model.ts";
import { CloseRunButton } from "./run-layout.tsx";
import type { RunBanner, RunPageContext } from "./run-page-model.ts";

/**
 * The run's header in the content pane (`runs.run-canvas`), the kit's content-pane header over a
 * hairline: what ran on its 40px tile, "Run 01jd8q · today 10:40 · updates live", the status
 * chip, **Run again** outlined with its icon where the page offers it, and ✕.
 */
export function RunCanvasHeader({
  run,
  context,
  runAgain,
}: {
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  /** Run again, or `undefined` where the page doesn't offer it in the header. */
  readonly runAgain: RunAgain | undefined;
}) {
  const row = canvasRowOf(run, context);
  return (
    <ContentHeader
      edge="hairline"
      picture={<WorkflowTile size="header" />}
      title={row.workflow}
      line={canvasHeaderLine(run, context)}
      actions={
        <div className="flex shrink-0 items-center gap-2">
          <StatusChip tone={row.chip.tone} dot={row.chip.dot}>
            {row.chip.word}
          </StatusChip>
          {runAgain === undefined ? null : (
            <Button icon={<RefreshIcon />} busy={runAgain.busy} onClick={runAgain.start}>
              {runPageWords.runAgain}
            </Button>
          )}
          <CloseRunButton />
        </div>
      }
    />
  );
}

/**
 * The banner of a run that waits on the person, as a strip across the pane: its round mark, the
 * sentence and **Review in Inbox**, filled, at the right, where the page can open the Inbox.
 */
export function NeedsYouStrip({
  banner,
  reviewInInbox,
}: {
  readonly banner: Extract<RunBanner, { kind: "callout" }>;
  readonly reviewInInbox: (() => void) | undefined;
}) {
  const sentenceId = useId();
  return (
    <section
      aria-label={banner.name}
      className="flex min-h-12 shrink-0 items-center gap-3 border-b border-border bg-warning-soft px-4 py-2"
    >
      {/* The pause mark of a waiting step's dot, so the strip and Every step say it alike. */}
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-warning text-surface forced-colors:border forced-colors:border-[CanvasText]">
        <PauseGlyph size="size-3" />
      </span>
      <p id={sentenceId} className="min-w-0 flex-1 text-body">
        {banner.lines.join(" ")}
      </p>
      {reviewInInbox === undefined ? null : (
        // Heard with what the strip says, as the run page's banner actions are (C461 BN1).
        <Button variant="primary" aria-describedby={sentenceId} onClick={reviewInInbox}>
          {runPageWords.reviewInInbox}
        </Button>
      )}
    </section>
  );
}
