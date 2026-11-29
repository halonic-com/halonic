import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { screenText } from "../words.ts";
import {
  libraryListColumn,
  oneLibraryListColumn,
  libraryColumnParts as parts,
} from "./library-list-column.ts";

/**
 * Draws the Library as a wide window does: its list `listWidth` wide in the window's list column,
 * its content pane in the page.
 */
function drawLibrary(studio: FakeStudio, listWidth: number): void {
  studio.elements.set(parts.list, 1);
  studio.rects.set(parts.list, { x: 0, y: 0, width: listWidth, height: 700 });
  studio.elements.set(parts.page, 1);
}

/** A demo whose rail has the Inbox, and Library, which draws itself `listWidth` wide on a click. */
function studioWithRail(listWidth: number): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", screenText.inbox.text, () => undefined);
  button(studio, "main", screenText.library.text, () => drawLibrary(studio, listWidth));
  return studio;
}

verifies("studio-click-test.library-list-column", () => {
  it("names library.list-column, the requirement it checks on the installed app", () => {
    expect(libraryListColumn.requirements).toEqual(["library.list-column"]);
  });

  it("passes a 340px list in the window's list column", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 340);
    await expect(oneLibraryListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("passes a list at the column's widest, 380px", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 380);
    await expect(oneLibraryListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("passes a list a pixel over the widest, 381px, as the browser rounds to whole pixels", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 381);
    await expect(oneLibraryListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as LIST_COLUMN_WIDTH for a list two pixels over the widest, 382px", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 382);
    await expect(oneLibraryListColumn(studio.context)).resolves.toEqual({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
      note: "The list column is 382px wide, not more than 0 and at most 380px.",
    });
  });

  it("fails as LIST_COLUMN_WIDTH for a list wider than 380px, naming its width", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 1000);
    await expect(oneLibraryListColumn(studio.context)).resolves.toEqual({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
      note: "The list column is 1000px wide, not more than 0 and at most 380px.",
    });
  });

  it("fails as LIST_COLUMN_WIDTH when the list reads 0 wide, as a hidden one does", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 0);
    await expect(oneLibraryListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "LIST_COLUMN_WIDTH",
    });
  });

  it("fails as TWO_LIST_COLUMNS when the page draws a list pane too", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 340);
    studio.elements.set(parts.inPage, 1);
    await expect(oneLibraryListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "TWO_LIST_COLUMNS",
    });
  });

  it("fails as NO_LIST_PANE when the window's list column shows no Library list", async () => {
    const studio = fakeStudio("Library");
    studio.elements.set(parts.page, 1);
    await expect(oneLibraryListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIST_PANE",
    });
  });

  it("fails as NO_LIBRARY_PAGE when the tab's page draws no content pane", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 340);
    studio.elements.delete(parts.page);
    await expect(oneLibraryListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIBRARY_PAGE",
    });
  });

  it("reads the Library's list in the window's list column, outside the tab's page", () => {
    expect(parts.list).toMatch(/^\/\/\*\[@data-place-list='library'\]/);
    expect(parts.list).not.toContain("data-tab-page");
    expect(parts.page).toContain("@data-tab-page and not(@hidden)");
    expect(parts.inPage).toContain("@data-tab-page and not(@hidden)");
  });

  it("waits for the Library, a lazy view, to draw its panes", async () => {
    const studio = fakeStudio("Library");
    const context = { ...studio.context, sleep: async () => drawLibrary(studio, 340) };
    await expect(oneLibraryListColumn(context)).resolves.toEqual({ passed: true });
  });

  it("waits for the page's content pane when the list is drawn before it", async () => {
    const studio = fakeStudio("Library");
    drawLibrary(studio, 340);
    studio.elements.delete(parts.page);
    // The page draws its own list pane first and becomes the content pane alone a moment later.
    studio.elements.set(parts.inPage, 1);
    const sleep = async () => {
      studio.elements.set(parts.page, 1);
      studio.elements.delete(parts.inPage);
    };
    const context = { ...studio.context, sleep };
    await expect(oneLibraryListColumn(context)).resolves.toEqual({ passed: true });
  });

  it("opens the Inbox, then Library on the rail in a wide window, then gives the size back", async () => {
    const studio = studioWithRail(340);
    await expect(libraryListColumn.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([screenText.inbox.text, screenText.library.text]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("goes on to Library when the rail has no Inbox", async () => {
    const studio = studioWithRail(340);
    studio.windows.get("main")?.buttons.delete(screenText.inbox.text);
    await expect(libraryListColumn.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as NO_LIBRARY_IN_RAIL when the rail has no Library, with the window's size given back", async () => {
    const studio = studioWithRail(340);
    studio.windows.get("main")?.buttons.delete(screenText.library.text);
    await expect(libraryListColumn.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIBRARY_IN_RAIL",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });
});
