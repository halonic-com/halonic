import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { HistoryFile } from "../merge-control/sim/history.ts";
import { historyReport } from "../merge-control/sim/history-report.ts";
import { importHistory } from "../merge-control/sim/import-github.ts";
import { leverReport } from "../merge-control/sim/lever-report.ts";
import { type Lever, leversNamed } from "../merge-control/sim/levers.ts";
import { gitHubReader } from "../pr-watcher/github.ts";
import { gitHubQueryReader } from "../snapshot/graphql.ts";

/**
 * pnpm exec node tooling/paperclip/src/cli/merge-history.ts --from 2026-11-22T00:00:00Z \
 *   --to 2026-11-24T22:00:00Z --out <history.json>
 * pnpm exec node tooling/paperclip/src/cli/merge-history.ts --history <history.json> \
 *   [--levers fail-fast,base-reuse,live-cloud-off-gate,flake-reruns,jump-limits | --levers all]
 *
 * The backtest's measurements (HAL-17910): the first form reads the pull
 * requests opened and merged between `--from` and `--to` from GitHub, with
 * the token in `GH_TOKEN`, and saves them; the second prints the merge-time
 * report's stage table, headline numbers, rounds and red causes for a saved
 * file. Reading 3 days takes about 15 minutes and 3,000 requests. With
 * `--levers`, each CI time lever named follows (HAL-21818): the same tables
 * with the lever on, next to the baseline.
 */

const { values } = parseArgs({
  options: {
    from: { type: "string" },
    to: { type: "string" },
    out: { type: "string" },
    history: { type: "string" },
    levers: { type: "string" },
  },
});

/** The report, and each lever's section after it. */
function reportOf(history: HistoryFile, levers: readonly Lever[]): string {
  const report = historyReport(history);
  return levers.length === 0 ? report : `${report}\n\n${leverReport(history, levers)}`;
}

async function main(): Promise<string> {
  // Named before the import, so a misspelt lever doesn't cost 15 minutes of reading.
  const levers = values.levers === undefined ? [] : leversNamed(values.levers);
  if (values.history !== undefined) {
    return reportOf(JSON.parse(readFileSync(values.history, "utf8")) as HistoryFile, levers);
  }
  const { from, to, out } = values;
  const token = process.env["GH_TOKEN"];
  if (from === undefined || to === undefined || out === undefined || token === undefined) {
    throw new Error("give --history <file>, or --from, --to and --out with GH_TOKEN set.");
  }
  const reader = {
    get: gitHubReader({ fetch, token }),
    query: gitHubQueryReader({ fetch, token }),
  };
  const history = await importHistory(reader, from, to, (line) => console.error(line));
  writeFileSync(out, `${JSON.stringify(history)}\n`);
  return reportOf(history, levers);
}

main().then(
  (report) => console.log(report),
  (error: unknown) => {
    console.error(`merge-history: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
