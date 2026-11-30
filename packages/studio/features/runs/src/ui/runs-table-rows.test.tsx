// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import type { AllRunsRow } from "../app/source-rows.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunsTable } from "./runs-table.tsx";

afterEach(unmountAll);

const now = new Date("2026-11-25T10:00:00Z");

function failedRun(id: string, startedAt: string): AllRunsRow {
  return {
    id,
    phase: "failed",
    startedAt,
    lineage: id,
    cost: { kind: "none" },
    title: "Weekly report",
    line: "Couldn't read 2 invoices",
    where: "Acme Ops",
    by: { kind: "workflow" },
    chip: { word: "Failed", tone: "danger" },
    label: `Run ${id}, Weekly report, failed.`,
    item: { kind: "run", hub: "acme", id },
    notice: { startedByMe: false, tookMs: 120_000 },
  };
}

function showTable(rows: readonly AllRunsRow[], loaded = true) {
  return render(
    <RunsTable
      rows={rows}
      now={now}
      timeZone="Europe/Madrid"
      loaded={loaded}
      failed={false}
      onOpen={() => undefined}
    />,
  );
}

/** A box drawn round rows: the kit's bordered List, or a group's cells drawing its edges. */
const boxSelector = ".rounded-md.border, .border-l.border-border, .border-r.border-border";

/** The main cell of a row, which carries the hairline above it. */
const mainCell = (root: HTMLElement, id: string) =>
  root.querySelector(`[data-row-id="${id}"] [role=gridcell]`);

verifies("runs.runs-table-rows", () => {
  it("draws one failed run a day on the pane, each under its day's heading, with no box", () => {
    const root = showTable([
      failedRun("run_01", "2026-11-25T08:00:00Z"),
      failedRun("run_02", "2026-11-24T08:00:00Z"),
      failedRun("run_03", "2026-11-20T08:00:00Z"),
    ]);
    expect(root.querySelectorAll("h3")).toHaveLength(3);
    expect(root.querySelectorAll("[data-row-id]")).toHaveLength(3);
    expect(root.querySelector(boxSelector)).toBeNull();
  });

  it("parts two runs of a day with a hairline", () => {
    const root = showTable([
      failedRun("run_01", "2026-11-25T08:00:00Z"),
      failedRun("run_02", "2026-11-25T07:00:00Z"),
    ]);
    expect(mainCell(root, "run_02")?.className).toContain("before:border-t");
    expect(root.querySelector(boxSelector)).toBeNull();
  });

  it("stands the loading rows on the pane too", () => {
    const root = showTable([], false);
    expect(root.querySelector("[aria-busy=true]")).not.toBeNull();
    expect(root.querySelector(boxSelector)).toBeNull();
  });
});
