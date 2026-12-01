import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import {
  changesNewTab,
  writerAfterActive,
  writerRow,
  writerRowOpen,
  writerTabs,
} from "./changes-new-tab.ts";
import { changesListParts, changesWords } from "./changes-plain-lists.ts";
import { tabXpath } from "./window-tabs.ts";

const ctrlClick = `Ctrl-click ${writerRow}`;
const ctrlEnter = `${keys.control}+${keys.enter}`;
const closeTab = `${keys.control}+w`;
const sizes = [
  { width: 1280, height: 800 },
  { width: 800, height: 600 },
];

/**
 * What the fake Studio does on a press: a new tab on Writer after the active one, which stays
 * (`beside`), a new tab that becomes the active one (`front`), a new tab that isn't right after the
 * active one (`elsewhere`), a new tab beside and Writer's What changed in the content pane too
 * (`both`), only What changed, as a plain click or Enter (`place`), or nothing at all (`nothing`).
 */
type Opens = "beside" | "front" | "elsewhere" | "both" | "place" | "nothing";

/** What each kind of press leaves: the new tab's place, if it opens one, and the pane on Writer. */
const leaves: Record<Opens, { readonly tab?: Opens; readonly pane?: true }> = {
  beside: { tab: "beside" },
  front: { tab: "front" },
  elsewhere: { tab: "elsewhere" },
  both: { tab: "beside", pane: true },
  place: { pane: true },
  nothing: {},
};

/** What the fake Studio does on each press, and what the page script answers about the focus. */
interface Presses {
  readonly click: Opens;
  readonly key: Opens;
  readonly focus: string;
}

/** One tab, on Changes once it is opened from Places, whose list has Writer's row. */
function studioThat(presses: Partial<Presses> = {}): FakeStudio {
  const { click = "beside", key = "beside", focus = "ON_ROW" } = presses;
  const studio = fakeStudio("Acme");
  const { elements, rootAttributes } = studio;
  elements.set(tabXpath, 1);
  rootAttributes.set("data-tab-id", "tab-1");
  studio.scriptAnswers.push(focus);
  button(studio, "main", changesWords.place.text, () => {
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = changesWords.since.text;
    elements.set(changesListParts.firstRow, 1);
    elements.set(writerRow, 1);
  });
  const press = (opens: Opens) => () => {
    const { tab, pane } = leaves[opens];
    if (pane) elements.set(writerRowOpen, 1);
    if (tab === undefined) return;
    elements.set(tabXpath, 2);
    elements.set(writerTabs, 1);
    elements.set(writerAfterActive, tab === "beside" ? 1 : 0);
    if (tab === "front") rootAttributes.set("data-tab-id", "tab-2");
  };
  button(studio, "main", ctrlClick, press(click));
  button(studio, "main", ctrlEnter, press(key));
  // The step closes a new tab: a click on it, then Ctrl W.
  button(studio, "main", writerTabs);
  button(studio, "main", closeTab, () => {
    elements.set(tabXpath, 1);
    elements.set(writerTabs, 0);
    elements.set(writerAfterActive, 0);
    rootAttributes.set("data-tab-id", "tab-1");
  });
  return studio;
}

/** What the step pressed after it opened Changes. */
function pressesOf(studio: FakeStudio): string[] {
  return studio.clicks.slice(studio.clicks.indexOf(changesWords.place.text) + 1);
}

verifies("studio-click-test.changes-new-tab-step", () => {
  it("runs right after the plain lists step, and names both new-tab requirements", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("changes-new-tab")).toBe(ids.indexOf("changes-plain-lists") + 1);
    expect(changesNewTab.requirements).toEqual([
      "source-control.change-list-new-tab",
      "source-control.change-list-new-tab-key",
    ]);
  });

  it("passes when the Ctrl-click and Ctrl Enter each add a Writer tab after the active one", async () => {
    const studio = studioThat();
    await expect(changesNewTab.run(studio.context)).resolves.toEqual({ passed: true });
    expect(pressesOf(studio)).toEqual([
      ctrlClick,
      writerTabs,
      closeTab,
      ctrlEnter,
      writerTabs,
      closeTab,
    ]);
    expect(studio.elements.get(tabXpath)).toBe(1);
    expect(studio.resizes).toEqual(sizes);
  });

  it("presses the row in the window's list column, and tells a Writer tab by its name", () => {
    expect(writerRow).toMatch(/^\/\/\*\[@data-place-list\]\/\/section/);
    expect(writerRow).toContain("[@role='gridcell'][starts-with(normalize-space(), 'Writer')]");
    expect(writerRowOpen).toBe(`${writerRow}[@aria-current='true']`);
    expect(writerTabs).toBe(
      `${tabXpath}[@aria-label='Writer' or starts-with(@aria-label, 'Writer, ')]`,
    );
  });

  it("moves the focus to Writer's row with a page script before Ctrl Enter", async () => {
    const studio = studioThat();
    await changesNewTab.run(studio.context);
    expect(studio.scripts).toEqual([[writerRow]]);
    expect(studio.scriptBodies[0]).toContain("row.focus();");
    expect(studio.scriptBodies[0]).toContain("document.activeElement");
  });

  it("fails with the counts when the Ctrl-click adds no tab, and presses no key", async () => {
    const studio = studioThat({ click: "nothing" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "TAB_NOT_OPENED",
      note: expect.stringContaining("Ctrl-click on Writer's row: 1 tabs before, 1 after."),
    });
    expect(pressesOf(studio)).toEqual([ctrlClick]);
    expect(studio.scripts).toEqual([]);
    expect(studio.resizes).toEqual(sizes);
  });

  it("fails when the Ctrl-click opens What changed in the pane, as a plain click does", async () => {
    const studio = studioThat({ click: "place" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "OPENED_IN_PLACE",
      note: expect.stringContaining("as a plain click does"),
    });
    // No tab was added, so none is closed.
    expect(pressesOf(studio)).toEqual([ctrlClick]);
  });

  it("fails with the counts when Ctrl Enter adds no tab, after the click's tab was closed", async () => {
    const studio = studioThat({ key: "nothing" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "TAB_NOT_OPENED",
      note: expect.stringContaining("Ctrl Enter on Writer's row: 1 tabs before, 1 after."),
    });
    expect(pressesOf(studio)).toEqual([ctrlClick, writerTabs, closeTab, ctrlEnter]);
  });

  it("fails when Ctrl Enter opens What changed in the pane, as a plain Enter does", async () => {
    const outcome = await changesNewTab.run(studioThat({ key: "place" }).context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "OPENED_IN_PLACE",
      note: expect.stringContaining("The Ctrl Enter opened Writer's What changed"),
    });
    expect(outcome).toMatchObject({ note: expect.stringContaining("as a plain Enter does") });
  });

  it.each([
    ["click", ctrlClick],
    ["key", ctrlEnter],
  ] as const)(
    "fails when the %s's new tab becomes the active one, and closes it again",
    async (press, made) => {
      const studio = studioThat({ [press]: "front" });
      const outcome = await changesNewTab.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "ACTIVE_TAB_CHANGED" });
      expect(pressesOf(studio).slice(-3)).toEqual([made, writerTabs, closeTab]);
      expect(studio.elements.get(tabXpath)).toBe(1);
    },
  );

  it("fails when the new tab isn't right after the active one, and closes it again", async () => {
    const studio = studioThat({ click: "elsewhere" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "ITEM_TAB_NOT_NEXT",
      note: expect.stringContaining("After the Ctrl-click"),
    });
    expect(pressesOf(studio)).toEqual([ctrlClick, writerTabs, closeTab]);
  });

  it("fails when a press opens the tab and also What changed in the content pane", async () => {
    const studio = studioThat({ key: "both" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "WHAT_CHANGED_OPENED",
      note: expect.stringContaining("The Ctrl Enter opened a tab and also"),
    });
    expect(pressesOf(studio).slice(-2)).toEqual([writerTabs, closeTab]);
  });

  it("passes when the pane was on Writer's What changed before the presses", async () => {
    const studio = studioThat();
    studio.elements.set(writerRowOpen, 1);
    await expect(changesNewTab.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails without pressing a key when the focus can't be moved to the row", async () => {
    const studio = studioThat({ focus: "ON BODY" });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "ROW_NOT_FOCUSED",
      note: expect.stringContaining("(ON BODY)"),
    });
    expect(pressesOf(studio)).toEqual([ctrlClick, writerTabs, closeTab]);
  });

  it("fails with the driver's reason when the row can't be Ctrl-clicked", async () => {
    const studio = studioThat();
    studio.windows.get("main")?.buttons.delete(ctrlClick);
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "CTRL_CLICK_REFUSED",
      note: expect.stringContaining(`(no such element: ${ctrlClick})`),
    });
  });

  it("fails with the driver's reason when the keys can't be pressed", async () => {
    const studio = studioThat();
    studio.windows.get("main")?.buttons.delete(ctrlEnter);
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "KEYS_REFUSED",
      note: expect.stringContaining(`(no shortcut: ${ctrlEnter})`),
    });
  });

  it("fails as TAB_NOT_CLOSED when a passing press's tab stays open after Ctrl W", async () => {
    const studio = studioThat();
    button(studio, "main", closeTab);
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "TAB_NOT_CLOSED",
      note: expect.stringContaining("The tab the Ctrl-click opened on Writer"),
    });
    expect(pressesOf(studio)).toEqual([ctrlClick, writerTabs, closeTab]);
  });

  it("fails without a press when the list has no row for Writer", async () => {
    const studio = studioThat();
    const openChanges = studio.windows.get("main")?.buttons.get(changesWords.place.text);
    button(studio, "main", changesWords.place.text, () => {
      openChanges?.();
      studio.elements.set(writerRow, 0);
    });
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_ITEM_ROW" });
    expect(pressesOf(studio)).toEqual([]);
  });

  it("fails without a press when a tab is already on Writer", async () => {
    const studio = studioThat();
    studio.elements.set(writerTabs, 1);
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "ITEM_TAB_OPEN" });
    expect(pressesOf(studio)).toEqual([]);
  });

  it("fails as NO_TABS when the strip shows no active tab", async () => {
    const studio = studioThat();
    studio.rootAttributes.delete("data-tab-id");
    const outcome = await changesNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_TABS" });
    expect(pressesOf(studio)).toEqual([]);
  });

  it("fails as NO_CHANGES when Places has no Changes, with the window's size given back", async () => {
    const studio = fakeStudio("Acme");
    await expect(changesNewTab.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGES",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails with the plain lists step's code when no changed row shows", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text, () => {
      const main = studio.windows.get("main");
      if (main !== undefined) main.text = changesWords.loadFailed.text;
    });
    await expect(changesNewTab.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "CHANGES_LOAD_FAILED",
    });
  });
});
