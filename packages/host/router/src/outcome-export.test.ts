import { DatabaseSync } from "node:sqlite";
import { verifies } from "@halonicjs/testing-spec";
import { beforeAll, expect, it } from "vitest";
import { loadCatalog, type ProviderCatalog } from "./catalog.ts";
import { exportRunOutcomes, type RunPage } from "./outcome-export.ts";
import { RouteOutcomeStore } from "./outcome-store.ts";
import { routeOutcomeOf } from "./run-outcome.ts";
import { acmeModels, acmeRouter } from "./test/test-catalog.ts";

/** A finished run the router sent to `cheap`, shaped like a `heartbeat-runs` entry. */
const stamped = {
  id: "run-stamped",
  issueId: "task-1",
  status: "succeeded",
  startedAt: "2026-11-25T10:00:00.000Z",
  processStartedAt: "2026-11-25T10:00:02.000Z",
  finishedAt: "2026-11-25T10:06:00.000Z",
  errorCode: null,
  usageJson: { billingType: "metered_api", costUsd: 0.13, inputTokens: 1_000_000, outputTokens: 0 },
  contextSnapshot: {
    halonicRouting: {
      v: 1,
      variant: "V7",
      alias: "cheap",
      tool: "opencode",
      model: "acme/open-flash",
      effort: null,
      addOns: [],
      step: "first",
    },
  },
};

/** A run that failed before its process started, with the stamp from its wake. */
const notStarted = { ...stamped, id: "run-not-started", status: "failed", processStartedAt: null };

/** The first page lists both runs; the second lists the stamped run again. */
const pages: RunPage[] = [[notStarted, stamped], [stamped]];

let catalog: ProviderCatalog;
beforeAll(async () => {
  const loaded = await loadCatalog({ models: acmeModels, router: acmeRouter });
  if (!loaded.ok) {
    throw new Error(JSON.stringify(loaded.error));
  }
  catalog = loaded.value;
});

function newStore(): RouteOutcomeStore {
  return new RouteOutcomeStore(new DatabaseSync(":memory:"));
}

verifies("router.outcome-export", () => {
  it("writes one row for the stamped run, however often the pages list it", async () => {
    const store = newStore();

    const first = await exportRunOutcomes(pages, catalog, store);

    expect(first).toEqual({ added: 1, known: 1, skipped: { "not-started": 1 } });
    expect(store.rows().map((row) => row.runId)).toEqual(["run-stamped"]);
  });

  it("adds no row on a second pass over the same pages", async () => {
    const store = newStore();
    await exportRunOutcomes(pages, catalog, store);

    const second = await exportRunOutcomes(pages, catalog, store);

    expect(second).toEqual({ added: 0, known: 2, skipped: { "not-started": 1 } });
    expect(store.rows()).toHaveLength(1);
  });

  it("reads a row back as it was written", () => {
    const store = newStore();
    const outcome = routeOutcomeOf(
      { ...stamped, status: "failed", errorCode: "provider_down", usageJson: { costUsd: 1 } },
      catalog,
    );
    if (outcome.kind !== "row") {
      throw new Error(`expected a row, got ${outcome.reason}`);
    }
    expect(outcome.row).toMatchObject({ costDrift: true, trainingEvidence: false });

    expect(store.add(outcome.row)).toBe(true);

    expect(store.rows()).toEqual([outcome.row]);
  });
});
