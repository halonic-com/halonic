import type { HistoryFile } from "./history.ts";
import { headlineRows, percent, stageLabels } from "./history-report.ts";
import type { Lever } from "./levers.ts";
import { type Measurements, measure, stageNames } from "./measure.ts";

/**
 * What each CI time lever would have saved on the recorded days (HAL-21818):
 * per lever, the headline numbers and the stage table with the lever on,
 * next to the baseline, and the new heads after ready it leaves.
 */

const tenth = (value: number) => Math.round(value * 10) / 10;

/** The change from `before` to `after`, signed; a share's change in percentage points. */
function change(before: number, after: number, isShare: boolean): string {
  const difference = isShare ? Math.round((after - before) * 100) : tenth(after - before);
  const unit = isShare ? " pt" : "";
  if (difference === 0) {
    return "–";
  }
  return `${difference > 0 ? "+" : ""}${difference}${unit}`;
}

/** New heads after ready, over all pull requests. */
const newHeads = (result: Measurements) => result.rounds.reduce((sum, row) => sum + row.changes, 0);

function leverSection(lever: Lever, baseline: Measurements, history: HistoryFile): string[] {
  const result = measure(lever.apply(history.pulls));
  return [
    `## ${lever.title} (${lever.task}, \`${lever.name}\`)`,
    "",
    `Assumes: ${lever.assumes}.`,
    "",
    "| Headline | Baseline | With lever | Change |",
    "| --- | --- | --- | --- |",
    ...headlineRows.map(([key, label, isShare]) => {
      const shown = (value: number) => (isShare ? percent(value) : String(value));
      const before = baseline.headline[key];
      const after = result.headline[key];
      return `| ${label} | ${shown(before)} | ${shown(after)} | ${change(before, after, isShare)} |`;
    }),
    "",
    "| Stage | Median | With lever | Mean | With lever | Mean saved |",
    "| --- | --- | --- | --- | --- | --- |",
    ...(["total", ...stageNames] as const).map((name) => {
      const before = baseline.stages[name];
      const after = result.stages[name];
      return `| ${stageLabels[name]} | ${before.median} | ${after.median} | ${before.mean} | ${after.mean} | ${tenth(before.mean - after.mean)} |`;
    }),
    "",
    `New heads after ready: ${newHeads(baseline)} → ${newHeads(result)}.`,
  ];
}

/** Each lever's section for `history`, after a line naming the days. */
export function leverReport(history: HistoryFile, levers: readonly Lever[]): string {
  const baseline = measure(history.pulls);
  return [
    `CI time levers on ${history.from} → ${history.to}, each on its own against the baseline above.`,
    ...levers.flatMap((lever) => ["", ...leverSection(lever, baseline, history)]),
  ].join("\n");
}
