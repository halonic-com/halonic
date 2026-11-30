import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { Rect } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { noticeText } from "./notice-bell.ts";
import { failedRunParts, narrowPaneWindow, runCanvasFailed } from "./run-canvas-failed.ts";
import { runCanvasParts } from "./run-canvas-look.ts";
import { runsFilterParts } from "./runs-filters.ts";
import { runsColumnParts } from "./runs-list-column.ts";

const header: Rect = { x: 520, y: 40, width: 760, height: 56 };

/** The runs table's rows as the page script reads them: flat, a 1px line between two runs. */
const flatRows = { sides: { left: "0px", right: "0px" }, parting: "1px" } as const;

/** What the fake Studio draws, as the step finds it; each part can be left out or changed. */
interface Drawn {
  readonly table?: boolean;
  readonly rows?: unknown;
  readonly filtered?: boolean;
  readonly onCanvas?: boolean;
  readonly strip?: Rect | undefined;
  readonly pageInNarrowPane?: boolean;
}

/**
 * Draws Runs, with the runs table in the pane, whose rows the page script reads as `rows`, and a
 * text filter that lists Weekly report's failed run, which opens on its canvas with a strip under
 * the header, and shows on the run page once the window is 1024 wide.
 */
function drawFailedRun(studio: FakeStudio, drawn: Drawn = {}): void {
  const { table = true, rows = flatRows, filtered = true } = drawn;
  const { onCanvas = true, pageInNarrowPane = true } = drawn;
  const strip = "strip" in drawn ? drawn.strip : { ...header, y: 96, height: 52 };
  studio.scriptAnswers.push(rows);
  button(studio, "main", screenText.runs.text, () => {
    studio.elements.set(runsFilterParts.textFilter, 1);
    if (table) studio.elements.set(runsColumnParts.tableInPane, 1);
  });
  studio.onType.set(runsFilterParts.textFilter, () => {
    if (filtered) studio.elements.set(runsColumnParts.firstRow, 1);
  });
  button(studio, "main", runsColumnParts.firstRow, () => {
    if (onCanvas) studio.elements.set(runCanvasParts.dockedCard, 1);
    studio.rects.set(failedRunParts.header, header);
    if (strip === undefined) return;
    studio.elements.set(failedRunParts.strip, 1);
    studio.rects.set(failedRunParts.strip, strip);
  });
  const setWindowSize = studio.context.driver.setWindowSize;
  studio.context.driver.setWindowSize = async (size) => {
    if (size.width === narrowPaneWindow.width && pageInNarrowPane) {
      studio.elements.set(runCanvasParts.pageHeading, 1);
    }
    return setWindowSize(size);
  };
}

/** Runs the step on a fake Studio drawn as `drawn` says. */
async function outcomeOf(drawn: Drawn = {}) {
  const studio = fakeStudio("Acme");
  drawFailedRun(studio, drawn);
  const outcome = await runCanvasFailed.run(studio.context);
  return { studio, outcome };
}

verifies("studio-click-test.run-canvas-failed", () => {
  it("passes a failed run with its strip under the header, then on the run page at 1024 wide", async () => {
    const { studio, outcome } = await outcomeOf();
    expect(outcome).toEqual({ passed: true });
    expect(studio.typed).toEqual([noticeText.weeklyReport.text]);
    expect(studio.scripts).toEqual([[runsColumnParts.tableInPane]]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      narrowPaneWindow,
      { width: 800, height: 600 },
    ]);
  });

  it("passes with a note when no day lists two runs, so no line between two runs is read", async () => {
    const { outcome } = await outcomeOf({ rows: { ...flatRows, parting: null } });
    expect(outcome).toEqual({
      passed: true,
      note: "No day lists two runs, so the line between two runs wasn't read.",
    });
  });

  it.each([
    ["no runs table in the pane", { table: false }, "NO_RUNS_TABLE"],
    ["no Weekly report run in the list", { filtered: false }, "NO_FAILED_RUN"],
    ["a run that isn't on its canvas", { onCanvas: false }, "RUN_NOT_ON_CANVAS"],
    ["no failed strip", { strip: undefined }, "NO_FAILED_STRIP"],
    [
      "a strip 16px in from the header's left",
      { strip: { ...header, x: 536 } },
      "STRIP_NOT_ACROSS",
    ],
    ["a strip narrower than the header", { strip: { ...header, width: 728 } }, "STRIP_NOT_ACROSS"],
    ["a strip 40px high", { strip: { ...header, height: 40 } }, "STRIP_TOO_LOW"],
    ["a run that stays on its canvas at 1024 wide", { pageInNarrowPane: false }, "RUN_NOT_ON_PAGE"],
  ])("fails %s", async (_case, drawn, code) => {
    const { studio, outcome } = await outcomeOf(drawn);
    expect(outcome).toMatchObject({ passed: false, code });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it.each([
    [
      "a day's rows in a box",
      { rows: { ...flatRows, sides: { left: "1px", right: "1px" } } },
      "ROWS_BOXED",
    ],
    [
      "no line between two runs of one day",
      { rows: { ...flatRows, parting: "0px" } },
      "NO_ROW_LINE",
    ],
  ])("fails %s before it types the filter", async (_case, drawn, code) => {
    const { studio, outcome } = await outcomeOf(drawn);
    expect(outcome).toMatchObject({ passed: false, code });
    expect(studio.typed).toEqual([]);
  });

  it("fails as NO_RUNS when Places has no Runs", async () => {
    const studio = fakeStudio("Acme");
    await expect(runCanvasFailed.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS",
    });
  });

  it("fails as NO_RUNS_LIST when Runs draws no text filter", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", screenText.runs.text, () => undefined);
    await expect(runCanvasFailed.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS_LIST",
    });
  });

  it("needs the notice bell's step, which leaves the failed run", () => {
    expect(runCanvasFailed.needs).toEqual(["notice-bell"]);
    expect(failedRunParts.strip).toContain("//section[@aria-label='Run failed']");
  });
});
