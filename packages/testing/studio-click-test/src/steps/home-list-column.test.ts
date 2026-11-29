import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { screenText } from "../words.ts";
import { homeListColumn, homeListParts, oneHomeListColumn } from "./home-list-column.ts";

/** Draws Home's list column from `x`, `width` wide, and the page from `pageX`. */
function drawHome(studio: FakeStudio, x: number, width: number, pageX: number): void {
  studio.elements.set(homeListParts.column, 1);
  studio.elements.set(homeListParts.list, 1);
  studio.rects.set(homeListParts.column, { x, y: 40, width, height: 760 });
  studio.rects.set(homeListParts.page, { x: pageX, y: 40, width: 1280 - pageX, height: 760 });
}

verifies("studio-click-test.home-list-column", () => {
  it("passes one list column between the rail and the page", async () => {
    const studio = fakeStudio("Home");
    drawHome(studio, 64, 380, 452);
    await expect(oneHomeListColumn(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as HOME_LIST_COLUMNS when the page draws a list column of its own", async () => {
    const studio = fakeStudio("Home");
    drawHome(studio, 64, 380, 452);
    studio.elements.set(homeListParts.ownColumn, 1);
    await expect(oneHomeListColumn(studio.context)).resolves.toEqual({
      passed: false,
      code: "HOME_LIST_COLUMNS",
      note: "Home shows 1 list column(s) in the window and 1 in its page, not 1 and 0.",
    });
  });

  it("fails as HOME_LIST_PLACE when the column runs over the page, naming the edges", async () => {
    const studio = fakeStudio("Home");
    drawHome(studio, 64, 380, 300);
    await expect(oneHomeListColumn(studio.context)).resolves.toEqual({
      passed: false,
      code: "HOME_LIST_PLACE",
      note: "The list column runs from 64px to 444px; the rail ends at 64px and the page starts at 300px.",
    });
  });

  it("fails as HOME_LIST_PLACE when the column starts over the rail or reads 0 wide", async () => {
    const overRail = fakeStudio("Home");
    drawHome(overRail, 0, 380, 452);
    await expect(oneHomeListColumn(overRail.context)).resolves.toMatchObject({
      passed: false,
      code: "HOME_LIST_PLACE",
    });
    const hidden = fakeStudio("Home");
    drawHome(hidden, 64, 0, 452);
    await expect(oneHomeListColumn(hidden.context)).resolves.toMatchObject({
      passed: false,
      code: "HOME_LIST_PLACE",
    });
  });

  it("waits for Home's view, a lazy one, to draw its list", async () => {
    const studio = fakeStudio("Home");
    const context = { ...studio.context, sleep: async () => drawHome(studio, 64, 380, 452) };
    await expect(oneHomeListColumn(context)).resolves.toEqual({ passed: true });
  });

  it("fails as NO_HOME_LIST when the column's box shows but Home's view never draws in it", async () => {
    const studio = fakeStudio("Home");
    studio.elements.set(homeListParts.column, 1);
    await expect(oneHomeListColumn(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_HOME_LIST",
    });
  });

  it("opens Home in a wide window, then gives the size back", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", screenText.home.text, () => drawHome(studio, 64, 380, 452));
    await expect(homeListColumn.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_HOME when Home can't be opened, with the window's size given back", async () => {
    const studio = fakeStudio("Acme");
    await expect(homeListColumn.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_HOME",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });
});
