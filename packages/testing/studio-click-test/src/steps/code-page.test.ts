import { access, readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { screenText } from "../words.ts";
import { codePage } from "./code-page.ts";
import { codePageFile, codeWords, codePageParts as parts } from "./code-page-parts.ts";
import { wideWindow } from "./wide-window.ts";

const repo = new URL("../../../../../", import.meta.url);

/** How the fake Code page strays from the app's; it strays in nothing by default. */
interface Strays {
  /** The rail has no Code, as for a folder without code. */
  readonly noRailEntry?: boolean;
  /** Code's list column shows no tree rows. */
  readonly noTree?: boolean;
  readonly noChips?: boolean;
  readonly noEmptyPane?: boolean;
  /** The rail's Code opens no list column titled "Code". */
  readonly noList?: boolean;
  /** The page draws its own tree beside the window's list column. */
  readonly twoTrees?: boolean;
  /** The search shows no row for Writer's file. */
  readonly noFileRow?: boolean;
  /** The pane's head shows the file's name without its folder. */
  readonly noFolderLine?: boolean;
  /** The pane shows no head for the open file. */
  readonly noHeader?: boolean;
}

/** What the fake page shows now. */
interface View {
  /**
   * Whether the rail has Code selected. The fake starts with it, as when a step before leaves a
   * file's tab open, which Code's entry holds; a click on the selected entry leaves the tab as it
   * is (HAL-21448).
   */
  codeSelected: boolean;
  onCode: boolean;
  typed: string;
  fileOpen: boolean;
}

/** How many elements each of the step's XPaths finds on the page now; none it doesn't name. */
function countsOf(view: View, strays: Strays): Map<string, number> {
  if (!view.onCode || strays.noList === true) return new Map();
  const header = view.fileOpen && strays.noHeader !== true ? 1 : 0;
  return new Map([
    [parts.list, 1],
    [parts.rows, strays.noTree === true ? 0 : 4],
    [parts.trees, strays.twoTrees === true ? 2 : 1],
    [parts.chips, strays.noChips === true ? 0 : 1],
    [parts.noFile, strays.noEmptyPane === true || view.fileOpen ? 0 : 1],
    [parts.search, 1],
    [parts.headerWithoutFolder, header],
    [parts.header, strays.noFolderLine === true ? 0 : header],
  ]);
}

/** A demo whose rail opens a Code page that shows what the app's does, but for `strays`. */
function studioWithCode(strays: Strays = {}): { studio: FakeStudio; context: StepContext } {
  const studio = fakeStudio("Acme");
  const view: View = { codeSelected: true, onCode: false, typed: "", fileOpen: false };
  button(studio, "main", screenText.library.text, () => {
    view.codeSelected = false;
    view.onCode = false;
  });
  if (strays.noRailEntry !== true) {
    button(studio, "main", codeWords.railEntry.text, () => {
      if (view.codeSelected) return;
      view.codeSelected = true;
      view.onCode = true;
    });
  }
  const fake = studio.context.driver;
  const driver = {
    ...fake,
    count: async (xpath: string) => countsOf(view, strays).get(xpath) ?? 0,
    type: async (_xpath: string, text: string) => {
      studio.typed.push(text);
      view.typed += text;
    },
    click: async (xpath: string) => {
      if (xpath !== parts.fileRow) return fake.click(xpath);
      if (!view.onCode || view.typed !== codePageFile.search || strays.noFileRow === true) {
        throw new Error("no such element: the file's row");
      }
      studio.clicks.push(codePageFile.path);
      view.fileOpen = true;
    },
  };
  return { studio, context: { ...studio.context, driver } };
}

const narrow = { width: 800, height: 600 };

verifies("studio-click-test.code-page-step", () => {
  describe("the Code page step, Code's page from the rail", () => {
    it("comes after the file tree's steps, and names its five requirements", () => {
      const ids = clickTestSteps.map((step) => step.id);
      expect(ids).toContain("files-tree-search");
      expect(ids.indexOf("code-page")).toBeGreaterThan(ids.indexOf("files-tree-search"));
      expect(codePage.requirements).toEqual([
        "files.rail-entry",
        "files.code-page",
        "files.code-list-chips",
        "files.code-pane-header",
        "studio.folder-facts",
      ]);
    });

    it("opens Library, then Code on the rail in a wide window, searches, opens Writer's file and reads its head", async () => {
      const { studio, context } = studioWithCode();
      await expect(codePage.run(context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([
        screenText.library.text,
        codeWords.railEntry.text,
        codePageFile.path,
      ]);
      expect(studio.typed).toEqual([codePageFile.search]);
      expect(studio.resizes).toEqual([wideWindow, narrow]);
    });

    it("fails as NO_CODE_IN_RAIL without Code on the rail, and gives the window its size back", async () => {
      const { studio, context } = studioWithCode({ noRailEntry: true });
      const outcome = await codePage.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_CODE_IN_RAIL" });
      expect(outcome).toMatchObject({ note: expect.stringContaining("Code isn't on the rail.") });
      // The screen's last words follow, here the fake page's "Acme".
      expect(outcome).toMatchObject({ note: expect.stringContaining("Acme") });
      expect(studio.resizes).toEqual([wideWindow, narrow]);
    });

    it.each([
      [{ noList: true }, "NO_CODE_PAGE"],
      [{ noTree: true }, "NO_CODE_TREE"],
      [{ noChips: true }, "NO_CODE_CHIPS"],
      [{ noEmptyPane: true }, "NO_EMPTY_PANE"],
    ] as const)("fails, given %o, as %s, having typed nothing", async (strays, code) => {
      const { studio, context } = studioWithCode(strays);
      await expect(codePage.run(context)).resolves.toMatchObject({ passed: false, code });
      expect(studio.typed).toEqual([]);
    });

    it("fails as NOT_ONE_LIST_COLUMN when the page draws its own tree beside the list column", async () => {
      const { studio, context } = studioWithCode({ twoTrees: true });
      const outcome = await codePage.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_ONE_LIST_COLUMN" });
      expect(outcome).toMatchObject({ note: expect.stringContaining("2 file trees") });
      expect(studio.typed).toEqual([]);
      expect(studio.resizes).toEqual([wideWindow, narrow]);
    });

    it("fails as NO_FILE_ROW when the search shows no row for Writer's file", async () => {
      const { context } = studioWithCode({ noFileRow: true });
      const outcome = await codePage.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_FILE_ROW" });
      expect(outcome).toMatchObject({ note: expect.stringContaining(codePageFile.path) });
    });

    it("fails as NO_PANE_HEADER, naming the folder, when the head shows no folder line", async () => {
      const { context } = studioWithCode({ noFolderLine: true });
      const outcome = await codePage.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_PANE_HEADER" });
      expect(outcome).toMatchObject({ note: expect.stringContaining(`"${codePageFile.folder}"`) });
    });

    it("fails as NO_PANE_HEADER, saying no head names the file, when the pane shows none", async () => {
      const { context } = studioWithCode({ noHeader: true });
      const outcome = await codePage.run(context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_PANE_HEADER" });
      expect(outcome).toMatchObject({
        note: `It ran in a 1280 × 800 window. The pane shows no head with ${codePageFile.name} as its heading.`,
      });
    });
  });

  describe("the words and files the Code page step relies on", () => {
    it.each(Object.values(codeWords))('"$text" is still in $file', async ({ text, file }) => {
      await expect(readFile(new URL(file, repo), "utf8")).resolves.toContain(`"${text}"`);
    });

    it("the Acme example the demo is made from holds Writer's file", async () => {
      expect(`${codePageFile.folder}/${codePageFile.name}`).toBe(codePageFile.path);
      expect(codePageFile.path).toContain(codePageFile.search);
      await expect(access(new URL(`examples/acme/${codePageFile.path}`, repo))).resolves.toBe(
        undefined,
      );
    });

    it("reads Code's list in the window's list column, found by its title, and the pane in the active tab", () => {
      expect(parts.list).toBe("//*[@data-place-list and .//h1[normalize-space()='Code']]");
      for (const xpath of [parts.rows, parts.chips, parts.search, parts.fileRow]) {
        expect(xpath.startsWith(parts.list), xpath).toBe(true);
      }
      const pane = "//div[@data-tab-page and not(@hidden)]//*[@data-pane='content']";
      for (const xpath of [parts.noFile, parts.header]) {
        expect(xpath.startsWith(pane), xpath).toBe(true);
      }
    });
  });
});
