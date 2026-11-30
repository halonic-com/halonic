import type { ProviderCatalog } from "./catalog.ts";
import type { RouteOutcomeStore } from "./outcome-store.ts";
import { routeOutcomeOf, type SkipReason } from "./run-outcome.ts";

/**
 * One page of run records: an answer of Paperclip's
 * `GET /api/companies/:company/heartbeat-runs`. That list has no paging yet,
 * so a pass is one read of the newest runs; a later read lists many of them
 * again, which the store's `run_id` cursor absorbs.
 */
export type RunPage = readonly unknown[];

/** What one export pass did, for the service's log. */
export interface ExportPass {
  /** Runs that got their row in this pass. */
  readonly added: number;
  /** Routed runs that already had their row. */
  readonly known: number;
  /** Runs that give no row, by reason. An `unfinished` run is read again on a later pass. */
  readonly skipped: Readonly<Partial<Record<SkipReason, number>>>;
}

/**
 * Reads `pages` of Paperclip run records and writes one `route_outcomes` row
 * per finished, routed run to `store`, priced with `catalog`. A run already in
 * the store is left alone, so passes can repeat over the same runs.
 *
 * @example
 * const pass = await exportRunOutcomes([await listRuns()], catalog, store);
 * log.info("route outcomes", pass);
 */
export async function exportRunOutcomes(
  pages: Iterable<RunPage> | AsyncIterable<RunPage>,
  catalog: ProviderCatalog,
  store: RouteOutcomeStore,
): Promise<ExportPass> {
  let added = 0;
  let known = 0;
  const skipped: Partial<Record<SkipReason, number>> = {};
  for await (const page of pages) {
    for (const record of page) {
      const outcome = routeOutcomeOf(record, catalog);
      if (outcome.kind === "skipped") {
        skipped[outcome.reason] = (skipped[outcome.reason] ?? 0) + 1;
      } else if (store.add(outcome.row)) {
        added += 1;
      } else {
        known += 1;
      }
    }
  }
  return { added, known, skipped };
}
