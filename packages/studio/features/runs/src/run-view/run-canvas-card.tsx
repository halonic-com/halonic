import type { RunEvent } from "@halonicjs/events";
import { SidePanel } from "@halonicjs/studio-kit";
import type { EngineWords } from "@halonicjs/studio-shell";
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

/** The card docked at the canvas's right: Every step, a hairline, then Details. */
export function DockedCard({
  run,
  context,
  list,
  logRead,
  entries,
  hasVersions,
  engine,
  onOpenEntry,
  onClose,
}: {
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  readonly list: RunsList;
  readonly logRead: ReturnType<typeof useRunLog>;
  readonly entries: readonly StepEntry[];
  readonly hasVersions: boolean | undefined;
  readonly engine: EngineWords;
  readonly onOpenEntry: (entryId: string | undefined) => void;
  /** The phone's Back, which this card never shows on; the shell wants one all the same. */
  readonly onClose: () => void;
}) {
  const log: readonly RunEvent[] | undefined = logRead.events;
  return (
    <div className="w-panel shrink-0">
      <SidePanel title={everyStepWords.heading} onClose={onClose}>
        <div className="flex flex-col gap-4">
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
      </SidePanel>
    </div>
  );
}
