import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, drawStyles, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import {
  changesListParts,
  changesPlainLists,
  changesWords,
  plainListLook,
} from "./changes-plain-lists.ts";

const repo = new URL("../../../../../", import.meta.url);

/** How the list is drawn: the row's height, both insets and the heading box's left edge. */
interface ListLook {
  rowHeight: string;
  rowInset: string;
  headingInset: string;
  headingX: number;
}

/** Draws the list's first row and heading: both boxes at x 200, 12px in, by default. */
function drawList(studio: FakeStudio, look: Partial<ListLook> = {}): void {
  const { rowHeight = "56px", rowInset = "12px", headingInset = "12px", headingX = 200 } = look;
  drawStyles(studio, changesListParts.firstRow, { height: rowHeight, "padding-left": rowInset });
  drawStyles(studio, changesListParts.heading, { "padding-left": headingInset });
  studio.rects.set(changesListParts.firstRow, { x: 200, y: 140, width: 600, height: 56 });
  studio.rects.set(changesListParts.heading, { x: headingX, y: 100, width: 600, height: 32 });
}

/** A Studio on a demo without history, whose Turn on history lists the demo's files. */
function demoWithoutHistory(): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", changesWords.place.text, () => {
    const main = studio.windows.get("main");
    if (main !== undefined)
      main.text = `Keep a history of your work ${changesWords.turnOnHistory.text}`;
  });
  button(studio, "main", changesWords.turnOnHistory.text, () => drawList(studio));
  return studio;
}

verifies("studio-click-test.changes-plain-lists", () => {
  it("turns history on in a wide window, measures the list, then gives the size back", async () => {
    const studio = demoWithoutHistory();
    await expect(changesPlainLists.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toContain(changesWords.turnOnHistory.text);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("reads the list in the window's list column, which a wide window draws outside the tab's page", () => {
    expect(changesListParts.firstRow).toMatch(/^\(\/\/\*\[@data-place-list\]\/\/section/);
    expect(changesListParts.heading).toMatch(/^\/\/\*\[@data-place-list\]\/\/section/);
    expect(changesListParts.firstRow).not.toContain("data-tab-page");
  });

  it("fails as PLAIN_ROW_SIZE when the first row is under 56px, naming its height", async () => {
    const studio = fakeStudio();
    drawList(studio, { rowHeight: "44px" });
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "PLAIN_ROW_SIZE",
      note: "The first row is 44px high and starts 12px in, not at least 56px and 12px.",
    });
  });

  it("fails as PLAIN_ROW_SIZE when the heading and the rows both start 16px in", async () => {
    const studio = fakeStudio();
    drawList(studio, { rowInset: "16px", headingInset: "16px" });
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "PLAIN_ROW_SIZE",
      note: "The first row is 56px high and starts 16px in, not at least 56px and 12px.",
    });
  });

  it("fails as HEADING_INSET when the heading starts 16px in over rows 12px in", async () => {
    const studio = fakeStudio();
    drawList(studio, { headingInset: "16px" });
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "HEADING_INSET",
      note: "The heading's words start at 216px on screen and the rows' at 212px.",
    });
  });

  it("fails as HEADING_INSET when both insets are 12px but the heading's box sits 4px right", async () => {
    const studio = fakeStudio();
    drawList(studio, { headingX: 204 });
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "HEADING_INSET",
      note: "The heading's words start at 216px on screen and the rows' at 212px.",
    });
  });

  it("passes when the heading's box sits 1px right of the rows', within subpixel rounding", async () => {
    const studio = fakeStudio();
    drawList(studio, { headingX: 201 });
    await expect(plainListLook(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as HEADING_INSET when the heading's box sits 2px left of the rows'", async () => {
    const studio = fakeStudio();
    drawList(studio, { headingX: 198 });
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "HEADING_INSET",
      note: "The heading's words start at 210px on screen and the rows' at 212px.",
    });
  });

  it("fails as CHANGES_LOAD_FAILED when the page says it couldn't load changes", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text, () => {
      const main = studio.windows.get("main");
      if (main !== undefined) main.text = changesWords.loadFailed.text;
    });
    await expect(changesPlainLists.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "CHANGES_LOAD_FAILED",
    });
  });

  it("fails as NO_GIT when the page says Halonic needs git", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text, () => {
      const main = studio.windows.get("main");
      if (main !== undefined) main.text = changesWords.noGit.text;
    });
    await expect(changesPlainLists.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_GIT",
    });
  });

  it("fails as NO_CHANGES when Places has no Changes, with the window's size given back", async () => {
    const studio = fakeStudio("Acme");
    await expect(changesPlainLists.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGES",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails as NO_CHANGED_ROWS when history is on and nothing is listed", async () => {
    const studio = demoWithoutHistory();
    button(studio, "main", changesWords.turnOnHistory.text);
    await expect(changesPlainLists.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGED_ROWS",
    });
  });

  it.each(Object.values(changesWords))("reads $text from $file", async ({ text, file }) => {
    const source = await readFile(new URL(file, repo), "utf8");
    expect(source).toContain(text);
  });
});
