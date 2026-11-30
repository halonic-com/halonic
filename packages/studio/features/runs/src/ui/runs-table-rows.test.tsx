// @vitest-environment jsdom

import { SKELETON_AFTER_MS } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { AllRunsRow } from "../app/source-rows.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunsTable } from "./runs-table.tsx";

afterEach(() => {
  vi.useRealTimers();
  unmountAll();
});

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

/** A row's cell classes, one by one: "border-t" mustn't match "before:border-t". */
function cellClasses(root: HTMLElement, id: string): string[] {
  return mainCell(root, id)?.className.split(/\s+/) ?? [];
}

verifies("runs.runs-table-row-lines", () => {
  it("draws a hairline below every run, a day's last too, and rounds the highlight", () => {
    const root = showTable([
      failedRun("run_01", "2026-11-25T08:00:00Z"),
      failedRun("run_02", "2026-11-25T07:00:00Z"),
      failedRun("run_03", "2026-11-24T08:00:00Z"),
    ]);
    for (const id of ["run_01", "run_02", "run_03"]) {
      const cell = cellClasses(root, id);
      expect(cell).toEqual(expect.arrayContaining(["before:bottom-0", "before:border-t"]));
      expect(cell).not.toContain("before:top-0");
      // The highlight under the pointer, with the 8px radius at both ends of the row.
      expect(cell).toEqual(
        expect.arrayContaining(["group-hover:bg-surface-subtle", "rounded-l-sm", "rounded-r-sm"]),
      );
    }
  });

  it("draws the same hairline below each loading row", () => {
    vi.useFakeTimers();
    const root = showTable([], false);
    act(() => {
      vi.advanceTimersByTime(SKELETON_AFTER_MS);
    });
    const rows = Array.from(root.querySelectorAll("[aria-busy=true] [aria-hidden=true] > div"));
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      expect(row.className.split(/\s+/)).toEqual(
        expect.arrayContaining(["before:bottom-0", "before:border-t"]),
      );
    }
  });
});
