import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { screenText } from "../words.ts";
import { inboxListColumn, listColumnParts, oneListColumn } from "./inbox-list-column.ts";

/** Draws the Inbox's list pane `listWidth` wide in the window's list column. */
function drawList(studio: FakeStudio, listWidth: number): void {
  studio.elements.set(listColumnParts.list, 1);
  studio.rects.set(listColumnParts.list, { x: 0, y: 0, width: listWidth, height: 700 });
}

verifies("studio-click-test.inbox-list-column", () => {
  it("passes a 340px list in the window's list column", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 340);
    await expect(oneListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("passes a list at the column's widest, 380px", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 380);
    await expect(oneListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("passes a list a pixel over the widest, 381px, as the browser rounds to whole pixels", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 381);
    await expect(oneListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as LIST_COLUMN_WIDTH for a list two pixels over the widest, 382px", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 382);
    await expect(oneListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
    });
  });

  it("fails as LIST_COLUMN_WIDTH for a list wider than 380px, naming its width", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 1000);
    await expect(oneListColumn(studio.context)).resolves.toEqual({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
      note: "The list column is 1000px wide, not more than 0 and at most 380px.",
    });
  });

  it("fails as TWO_LIST_COLUMNS when the page draws a list pane too", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 340);
    studio.elements.set(listColumnParts.inPage, 1);
    await expect(oneListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "TWO_LIST_COLUMNS",
    });
  });

  it("reads the list in the window's list column, outside the tab's page", () => {
    expect(listColumnParts.list).toMatch(/^\/\/\*\[@data-place-list\]/);
    expect(listColumnParts.list).not.toContain("data-tab-page");
    expect(listColumnParts.inPage).toContain("@data-tab-page and not(@hidden)");
  });

  it("waits for the Inbox, a lazy view, to draw its list pane", async () => {
    const studio = fakeStudio("Inbox");
    const context = { ...studio.context, sleep: async () => drawList(studio, 340) };
    await expect(oneListColumn(context)).resolves.toEqual({ passed: true });
  });

  it("fails as LIST_COLUMN_WIDTH when the list reads 0 wide, as a hidden one does", async () => {
    const studio = fakeStudio("Inbox");
    drawList(studio, 0);
    await expect(oneListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
    });
  });

  it("opens the Inbox in a wide window, then gives the size back", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", screenText.inbox.text, () => drawList(studio, 340));
    await expect(inboxListColumn.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_INBOX when Places has no Inbox, with the window's size given back", async () => {
    const studio = fakeStudio("Acme");
    await expect(inboxListColumn.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_INBOX",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails as NO_LIST_PANE when the window's list column shows no Inbox list", async () => {
    const studio = fakeStudio("Inbox");
    await expect(oneListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIST_PANE",
    });
  });
});
