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

/** Draws the list's first row and heading with the given height and insets, the kit's by default. */
function drawList(studio: FakeStudio, rowHeight = "56px", headingInset = "12px"): void {
  drawStyles(studio, changesListParts.firstRow, { height: rowHeight, "padding-left": "12px" });
  drawStyles(studio, changesListParts.heading, { "padding-left": headingInset });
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

  it("fails as PLAIN_ROW_SIZE when the first row is under 56px, naming its height", async () => {
    const studio = fakeStudio();
    drawList(studio, "44px");
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "PLAIN_ROW_SIZE",
      note: "The first row is 44px high and starts 12px in, not at least 56px and 12px.",
    });
  });

  it("fails as HEADING_INSET when the heading starts 16px in over rows 12px in", async () => {
    const studio = fakeStudio();
    drawList(studio, "56px", "16px");
    await expect(plainListLook(studio.context)).resolves.toEqual({
      passed: false,
      code: "HEADING_INSET",
      note: "The heading starts 16px in and the rows 12px.",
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
