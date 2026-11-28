import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { listColumnParts, listColumnWidth } from "./inbox-list-column.ts";

/** Draws the Inbox's page `pageWidth` wide with its list pane `listWidth` wide. */
function drawPanes(studio: FakeStudio, pageWidth: number, listWidth: number): void {
  studio.elements.set(listColumnParts.list, 1);
  studio.rects.set(listColumnParts.page, { x: 0, y: 0, width: pageWidth, height: 700 });
  studio.rects.set(listColumnParts.list, { x: 0, y: 0, width: listWidth, height: 700 });
}

verifies("studio-click-test.inbox-list-column", () => {
  it("passes a list 34 % of a 1000px page", async () => {
    const studio = fakeStudio("Inbox");
    drawPanes(studio, 1000, 340);
    await expect(listColumnWidth(studio.context)).resolves.toEqual({ passed: true });
  });

  it("passes a list capped at 380px on a 1200px page", async () => {
    const studio = fakeStudio("Inbox");
    drawPanes(studio, 1200, 380);
    await expect(listColumnWidth(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as LIST_COLUMN_WIDTH when the list fills the page, naming both widths", async () => {
    const studio = fakeStudio("Inbox");
    drawPanes(studio, 1000, 1000);
    await expect(listColumnWidth(studio.context)).resolves.toEqual({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
      note: "The list column is 1000px on a 1000px page, not 340px (34 % of the page, at most 380px).",
    });
  });

  it("fails as NO_LIST_PANE when the Inbox shows no list pane", async () => {
    const studio = fakeStudio("Inbox");
    await expect(listColumnWidth(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIST_PANE",
    });
  });
});
