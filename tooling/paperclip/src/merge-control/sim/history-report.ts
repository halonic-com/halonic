import type { HistoryFile } from "./history.ts";
import {
  type Distribution,
  type Headline,
  measure,
  type StageName,
  stageNames,
} from "./measure.ts";

/**
 * The backtest's measurements as Markdown, with the merge-time report's own
 * headline numbers (HAL-17891, 945 pull requests of 22–24 Nov) next to them
 * and how far each is off, so a run shows whether it reproduces the report.
 */

/** The report's headline numbers, from its section 1. */
export const reportHeadline: Omit<Headline, "pulls"> = {
  medianReadyToMerged: 73,
  medianRunsPerPull: 3,
  meanHeadsPerPull: 3.1,
  firstHeadShare: 0.25,
  redPullShare: 0.45,
  unsignedRedShare: 0.44,
  rebasedAfterApprovalShare: 0.17,
};

/** The headline rows: the field, its label and whether it is a share. */
export const headlineRows: readonly (readonly [keyof typeof reportHeadline, string, boolean])[] = [
  ["medianReadyToMerged", "Median ready → merged (min)", false],
  ["medianRunsPerPull", "CI runs per pull request (median)", false],
  ["meanHeadsPerPull", "Heads per pull request (mean)", false],
  ["firstHeadShare", "Merged on their first head, queued once", true],
  ["redPullShare", "With a red PR CI run after ready", true],
  ["unsignedRedShare", "Red runs failing on the unsigned decision note", true],
  ["rebasedAfterApprovalShare", "Rebased after approval", true],
];

/** The stage table's row labels. */
export const stageLabels: Readonly<Record<StageName | "total", string>> = {
  total: "Total: ready → merged",
  readyToLastPush: "A. ready → last push",
  lastPushToGreen: "B. last push → CI green on the final head",
  greenToApproval: "C. final head green → final approval",
  approvedToQueued: "D. approved and green → queued (Merger)",
  queuedToMerged: "E. queued → merged (merge group)",
};

/** A 0–1 share as a whole percent. */
export const percent = (value: number) => `${Math.round(value * 100)}%`;

function headlineTable(headline: Headline): string[] {
  return [
    "| Headline | Backtest | Report | Off by |",
    "| --- | --- | --- | --- |",
    ...headlineRows.map(([key, label, isShare]) => {
      const ours = headline[key];
      const theirs = reportHeadline[key];
      const shown = (value: number) => (isShare ? percent(value) : String(value));
      const off = theirs === 0 ? "–" : percent(Math.abs(ours - theirs) / theirs);
      return `| ${label} | ${shown(ours)} | ${shown(theirs)} | ${off} |`;
    }),
  ];
}

function stageRow(label: string, value: Distribution, totalMean: number): string {
  const part = totalMean === 0 ? "–" : percent(value.mean / totalMean);
  return `| ${label} | ${value.median} | ${value.p75} | ${value.p90} | ${value.mean} | ${part} |`;
}

/** The measurements of a history file, as the report's tables. */
export function historyReport(history: HistoryFile): string {
  const result = measure(history.pulls);
  const { headline, stages, queue } = result;
  const totalMean = stages.total.mean;
  const removals = Object.entries(queue.removalsByReason).map(
    ([reason, count]) => `${count} ${reason}`,
  );
  return [
    `Backtest ${history.from} → ${history.to}: ${headline.pulls} pull requests opened and merged, ${result.complete} with complete data.`,
    "",
    ...headlineTable(headline),
    "",
    "| Stage | Median | p75 | p90 | Mean | Share of mean |",
    "| --- | --- | --- | --- | --- | --- |",
    ...(["total", ...stageNames] as const).map((name) =>
      stageRow(stageLabels[name], stages[name], totalMean),
    ),
    "",
    "| Cause of the new head | Changes | Pull requests | Wait before it (median) |",
    "| --- | --- | --- | --- |",
    ...result.rounds.map(
      (row) => `| ${row.cause} | ${row.changes} | ${percent(row.pullShare)} | ${row.medianWait} |`,
    ),
    "",
    `Red PR CI runs after ready: ${result.redRuns}. By cause (a run can have more than one): ${Object.entries(
      result.redKinds,
    )
      .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
      .map(([kind, count]) => `${kind} ${count}`)
      .join(", ")}.`,
    `Merge queue: ${percent(queue.queuedMoreThanOnceShare)} queued more than once, losing a median of ${queue.medianLostToRequeues} min between the first and the last entry. Removals: ${removals.join(", ") || "none"}.`,
  ].join("\n");
}
