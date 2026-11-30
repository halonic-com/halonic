import type { RunEvent } from "@halonicjs/events";
import type { EngineWords } from "@halonicjs/studio-shell";
import { useId } from "react";
import type { SourcedRun } from "../api.ts";
import { everyStepWords } from "../run-words.ts";
import type { RunsList } from "../runs-list.ts";
import { Details } from "./details.tsx";
import { detailRows } from "./details-model.ts";
import { EveryStep, type useRunLog } from "./every-step.tsx";
import type { StepEntry } from "./every-step-model.ts";
import { LogUnread } from "./run-layout.tsx";
import type { RunPageContext } from "./run-page-model.ts";
import { routineOf, startedVersion } from "./run-page-shared.tsx";

/**
 * The card docked at the canvas's right: Every step, a hairline, then Details, both headed in
 * small capitals. It is the kit's `SidePanel` frame (scrolling body, hairline at its left) without
 * a header row or the panel's focus on mount: the card is part of the page, so opening a run, a
 * run that shows after loading, or a step panel closing leaves focus where it was. While a step
 * panel stands in its place it stays mounted but hidden, so the panel's close can give focus back
 * to the row that opened it.
 */
export function DockedCard({
  run,
  context,
  list,
  logRead,
  entries,
  hasVersions,
  engine,
  onOpenEntry,
  hidden,
}: {
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  readonly list: RunsList;
  readonly logRead: ReturnType<typeof useRunLog>;
  readonly entries: readonly StepEntry[];
  readonly hasVersions: boolean | undefined;
  readonly engine: EngineWords;
  readonly onOpenEntry: (entryId: string | undefined) => void;
  /** While a step panel stands in the card's place. */
  readonly hidden: boolean;
}) {
  const log: readonly RunEvent[] | undefined = logRead.events;
  const titleId = useId();
  return (
    <aside
      aria-labelledby={titleId}
      hidden={hidden}
      // The class too: a `flex` class would otherwise outrank the attribute's `display: none`.
      className={`${hidden ? "hidden" : "flex"} min-h-0 w-panel shrink-0 flex-col border-s border-border bg-surface text-fg`}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="flex flex-col gap-4">
          {/* Headed as Details is, with no header row of its own; the rows' own padding is most of
              the gap under the heading (HAL-22134, Noah on HAL-22150). */}
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-label uppercase text-fg-muted">
              {everyStepWords.heading}
            </h2>
            {log === undefined ? (
              <LogUnread failure={logRead.failure} retry={logRead.retry} engine={engine} />
            ) : (
              <EveryStep
                log={log}
                entries={entries}
                openEntry={undefined}
                onOpenEntry={onOpenEntry}
                docked
              />
            )}
          </div>
          <hr className="border-border" />
          <Details
            rows={detailRows(run, context, routineOf(list, run))}
            version={startedVersion(log)}
            logRead={log !== undefined}
            hasVersions={hasVersions}
            runId={run.summary.id}
            now={context.now}
          />
        </div>
      </div>
    </aside>
  );
}
