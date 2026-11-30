import { type RunEvent, type RunSummary, type RunVersion, summarize } from "@halonicjs/events";
import { Callout } from "@halonicjs/studio-kit";
import { useState } from "react";
import type { SourcedRun } from "../api.ts";
import { runPageWords } from "../run-words.ts";
import type { RunsList } from "../runs-list.ts";
import { entryIdOfStep } from "./every-step-model.ts";

/**
 * The entry the step panel shows, and how to change it. The step the page was asked to open on
 * (`step`) opens its entry once per run, when the log is first read; closing it doesn't open it
 * again. A live run that hadn't reached the step by then opens at the top.
 */
export function useOpenEntry(
  runId: string,
  step: string | undefined,
  asked: number | undefined,
  log: readonly RunEvent[] | undefined,
  summary: RunSummary | undefined,
) {
  const [openEntry, setOpenEntry] = useState<string>();
  const [opened, setOpened] = useState<string>();
  const request = step === undefined ? undefined : `${runId}/${step}/${asked ?? 0}`;
  if (step !== undefined && request !== opened && log !== undefined && summary !== undefined) {
    setOpened(request);
    setOpenEntry(entryIdOfStep(log, summarize(log) ?? summary, step));
  }
  return [openEntry, setOpenEntry] as const;
}

/** The red banner for a log with a damaged line; nothing for a log that reads whole. */
export function DamagedLogBanner({ line }: { readonly line: number | undefined }) {
  if (line === undefined) return null;
  return (
    <section aria-label={runPageWords.damagedLogName}>
      <Callout tone="danger">{runPageWords.damagedLog(line)}</Callout>
    </section>
  );
}

/** The routine that started the run, when it has one and the workspace still has it. */
export function routineOf(list: RunsList, run: SourcedRun) {
  const { trigger } = run.summary;
  return trigger !== null && "routineId" in trigger
    ? list.source.routine(trigger.routineId)
    : undefined;
}

/** What the run's `run.started` says it ran; `undefined` for a log from before it said. */
export function startedVersion(log: readonly RunEvent[] | undefined): RunVersion | undefined {
  const started = log?.find((event) => event.type === "run.started");
  return started?.type === "run.started" ? started.version : undefined;
}
