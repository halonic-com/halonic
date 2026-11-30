import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { screenText } from "../words.ts";
import { drawnLook } from "./run-canvas-look.test-helper.ts";
import { runCanvasParts } from "./run-canvas-look.ts";
import { runsColumnParts, runsInListColumn, runsListColumn } from "./runs-list-column.ts";

/** What the open run's ✕ does: closes it, does nothing, or isn't there. */
type CloseButton = "closes" | "stuck" | "missing";

/** The runs table's rows as the page script reads them: flat, a 1px line between two runs. */
const flatRows = { sides: { left: "0px", right: "0px" }, parting: "1px" } as const;

/**
 * Draws the Runs list in the window's list column, with one run whose click opens it beside on
 * its canvas, and the run's ✕, which brings the runs table back. The page scripts read the canvas,
 * then the table's rows, as `canvas` and `rows` give them.
 */
function drawList(
  studio: FakeStudio,
  opens = true,
  close: CloseButton = "closes",
  { canvas = drawnLook as unknown, rows = flatRows as unknown } = {},
): void {
  studio.elements.set(runsColumnParts.list, 1);
  studio.elements.set(runsColumnParts.firstRow, 1);
  studio.scriptAnswers.push(canvas, rows);
  button(studio, "main", runsColumnParts.firstRow, () => {
    if (!opens) return;
    studio.elements.set(runsColumnParts.runInPane, 1);
    studio.elements.set(runCanvasParts.dockedCard, 1);
    if (close === "missing") return;
    studio.elements.set(runsColumnParts.closeRun, 1);
    button(studio, "main", runsColumnParts.closeRun, () => {
      if (close === "closes") studio.elements.set(runsColumnParts.tableInPane, 1);
    });
  });
}

verifies("studio-click-test.runs-list-column", () => {
  it("passes when the run listed in the window's list column shows in the page's pane and its ✕ closes it", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio);
    await expect(runsInListColumn(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([runsColumnParts.firstRow, runsColumnParts.closeRun]);
  });

  it("fails as RUN_NOT_ON_CANVAS when the pane has no Every step card", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio);
    button(studio, "main", runsColumnParts.firstRow, () => {
      studio.elements.set(runsColumnParts.runInPane, 1);
    });
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "RUN_NOT_ON_CANVAS",
    });
    expect(studio.clicks).toEqual([runsColumnParts.firstRow]);
  });

  it("fails with the canvas's look when it isn't drawn as its looks say, before closing it", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio, true, "closes", { canvas: { ...drawnLook, arrows: [] } });
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_ARROWS",
    });
    expect(studio.clicks).toEqual([runsColumnParts.firstRow]);
  });

  it("fails with the table's rows when the table that comes back boxes them", async () => {
    const studio = fakeStudio("Runs");
    const boxed = { ...flatRows, sides: { left: "1px", right: "1px" } };
    drawList(studio, true, "closes", { rows: boxed });
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "ROWS_BOXED",
    });
    expect(studio.scripts).toEqual([[runCanvasParts.pane], [runsColumnParts.tableInPane]]);
  });

  it("fails as NO_CLOSE_BUTTON when the run in the pane has no ✕", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio, true, "missing");
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CLOSE_BUTTON",
    });
  });

  it("fails as TABLE_NOT_BACK when the ✕ doesn't bring the runs table back", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio, true, "stuck");
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "TABLE_NOT_BACK",
    });
  });

  it("passes with a note when the workspace lists no run", async () => {
    const studio = fakeStudio("Runs");
    studio.elements.set(runsColumnParts.list, 1);
    await expect(runsInListColumn(studio.context)).resolves.toEqual({
      passed: true,
      note: "The workspace lists no run, so no run was opened.",
    });
  });

  it("fails as TWO_LIST_COLUMNS when the page draws a list column too", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio);
    studio.elements.set(runsColumnParts.inPage, 1);
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "TWO_LIST_COLUMNS",
    });
  });

  it("fails as NO_RUNS_LIST when the window's list column shows no Runs list", async () => {
    const studio = fakeStudio("Runs");
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS_LIST",
    });
  });

  it("fails as RUN_NOT_IN_PANE when the run doesn't replace the runs table", async () => {
    const studio = fakeStudio("Runs");
    drawList(studio, false);
    await expect(runsInListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "RUN_NOT_IN_PANE",
    });
  });

  it("reads the list in the window's list column and the run in the active tab's page", () => {
    expect(runsColumnParts.list).toMatch(/^\/\/\*\[@data-place-list\]/);
    expect(runsColumnParts.list).not.toContain("data-tab-page");
    expect(runsColumnParts.inPage).toContain("@data-tab-page and not(@hidden)");
    expect(runsColumnParts.runInPane).toContain("not(.//*[@data-part='runs-table'])");
    expect(runsColumnParts.closeRun).toContain("@data-tab-page and not(@hidden)");
    expect(runsColumnParts.closeRun).toContain("@aria-label='Close run'");
    expect(runsColumnParts.tableInPane).toContain("@data-tab-page and not(@hidden)");
  });

  it("opens Runs in a wide window, then gives the size back", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", screenText.runs.text, () => drawList(studio));
    await expect(runsListColumn.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_RUNS when Places has no Runs, with the window's size given back", async () => {
    const studio = fakeStudio("Acme");
    await expect(runsListColumn.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });
});
