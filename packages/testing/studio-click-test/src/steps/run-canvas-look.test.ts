import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { fakeStudio } from "../fake-studio.test-helper.ts";
import { drawnLook, label } from "./run-canvas-look.test-helper.ts";
import {
  canvasLookFailure,
  canvasLookOf,
  runCanvasParts,
  runCanvasText,
} from "./run-canvas-look.ts";

const repo = new URL("../../../../../", import.meta.url);

/** The outcome of the canvas checks on the page script's `answer`. */
async function outcomeOf(answer: unknown) {
  const studio = fakeStudio("Runs");
  studio.scriptAnswers.push(answer);
  const outcome = await canvasLookFailure(studio.context);
  expect(studio.scripts).toEqual([[runCanvasParts.pane]]);
  return outcome;
}

verifies("studio-click-test.runs-list-column", () => {
  describe("the run on its canvas", () => {
    it("passes a canvas drawn as its looks say", async () => {
      await expect(outcomeOf(drawnLook)).resolves.toBeUndefined();
    });

    it("passes one step with no line to join", async () => {
      await expect(outcomeOf({ ...drawnLook, line: null, marks: [110] })).resolves.toBeUndefined();
    });

    it.each([
      [
        "a heading in another size",
        { headings: [drawnLook.headings[0], { ...label, text: "Details", fontSize: "14px" }] },
        "CARD_HEADINGS_DIFFER",
      ],
      [
        "headings not in capitals",
        { headings: drawnLook.headings.map((each) => ({ ...each, textTransform: "none" })) },
        "CARD_HEADINGS_DIFFER",
      ],
      ["one heading only", { headings: [drawnLook.headings[0]] }, "CARD_HEADINGS_DIFFER"],
      ["no line between two marks", { line: null }, "NO_STEP_LINE"],
      ["a 2px line", { line: { width: 2, top: 110, bottom: 190 } }, "STEP_LINE_OFF"],
      [
        "a line that stops short of the last mark",
        { line: { width: 1, top: 110, bottom: 170 } },
        "STEP_LINE_OFF",
      ],
      ["no arrow", { arrows: [] }, "NO_ARROWS"],
      ["a path taken 1.5 wide", { arrows: [{ taken: true, width: "1.5" }] }, "ARROW_WIDTHS_OFF"],
      ["another arrow 2 wide", { arrows: [{ taken: false, width: "2" }] }, "ARROW_WIDTHS_OFF"],
      ["no dot", { dots: [] }, "NO_STATUS_DOT"],
      [
        "a 10 : 200 dot",
        { dots: [{ step: "write", card: 200, dot: 10, dx: 0, dy: 0 }] },
        "DOT_SIZE_OFF",
      ],
      [
        "a dot inside the card",
        { dots: [{ step: "write", card: 200, dot: 18, dx: -9, dy: 9 }] },
        "DOT_OFF_CORNER",
      ],
    ])("fails %s", async (_case, change, code) => {
      await expect(outcomeOf({ ...drawnLook, ...change })).resolves.toMatchObject({
        passed: false,
        code,
      });
    });

    it("fails as CANVAS_UNREAD when the page script gives no canvas", async () => {
      await expect(outcomeOf(null)).resolves.toMatchObject({
        passed: false,
        code: "CANVAS_UNREAD",
      });
      expect(canvasLookOf({ ...drawnLook, marks: "none" })).toBeUndefined();
    });

    it("reads the docked card and the page heading in the active tab's content pane", () => {
      expect(runCanvasParts.dockedCard).toContain("@data-tab-page and not(@hidden)");
      expect(runCanvasParts.dockedCard).toContain("//aside[.//h2[normalize-space()='Every step']]");
      expect(runCanvasParts.pageHeading).toContain("//h1[not(contains(");
    });

    it.each(Object.values(runCanvasText))("$text is still in $file", async ({ text, file }) => {
      expect(await readFile(new URL(file, repo), "utf8")).toContain(text);
    });
  });
});
