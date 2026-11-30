import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { placeNamed } from "../screen.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { codeChangedChip, changedChipParts as parts } from "./code-changed-chip.ts";
import { codeWords } from "./code-page-parts.ts";
import { removedLine, reviewedFile, reviewWords } from "./file-review-seed.ts";

const seedArgs = [reviewedFile.path, removedLine];

/** How the fake app answers: its rail, the chip's count, Writer's row and the pane's review bar. */
interface ChipScript {
  readonly codeOnRail?: boolean;
  readonly libraryOnRail?: boolean;
  readonly chipCounts?: boolean;
  readonly rowShows?: boolean;
  readonly barShows?: boolean;
}

/**
 * The demo as the Code page step leaves it, with Code's page open. As in the app, a click on Code while its
 * page is open does nothing, and only a page opened after the seed reads the record: its chip
 * counts the file and its pane shows the review bar.
 */
function studioWithChip(script: ChipScript = {}): FakeStudio {
  const { codeOnRail = true, libraryOnRail = true, chipCounts = true } = script;
  const { rowShows = true, barShows = true } = script;
  const studio = fakeStudio("Acme");
  const page = { open: true, readsRecord: false };
  const bar = (shown: boolean) => studio.elements.set(parts.acceptFile, shown ? 1 : 0);
  const chip = () => studio.elements.set(parts.chipForOne, chipCounts && page.readsRecord ? 1 : 0);
  if (libraryOnRail) {
    button(studio, "main", screenText.library.text, () => {
      page.open = false;
      page.readsRecord = false;
      chip();
    });
  }
  if (codeOnRail) {
    button(studio, "main", codeWords.railEntry.text, () => {
      if (page.open) return;
      page.open = true;
      page.readsRecord = studio.scripts.length > 0;
      chip();
    });
  }
  button(studio, "main", reviewWords.changedChip.text);
  if (rowShows) {
    button(studio, "main", parts.fileRow, () => {
      if (!barShows || !page.readsRecord) return;
      bar(true);
      button(studio, "main", reviewWords.acceptFile.text, () => bar(false));
    });
  }
  return studio;
}

verifies("studio-click-test.code-changed-chip-step", () => {
  it("runs after Code's page and before the file tab's review bar", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("code-changed-chip")).toBe(ids.indexOf("code-page") + 1);
    expect(ids.indexOf("file-review-bar")).toBe(ids.indexOf("code-changed-chip") + 1);
  });

  it("reads the chip's one file, picks Changed, opens the file and accepts it", async () => {
    const studio = studioWithChip();
    await expect(codeChangedChip.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.scripts).toEqual([seedArgs]);
    expect(studio.typed).toEqual([`${keys.escape}${reviewedFile.search}`]);
    expect(studio.clicks).toEqual([
      screenText.library.text,
      codeWords.railEntry.text,
      reviewWords.changedChip.text,
      parts.fileRow,
      reviewWords.acceptFile.text,
    ]);
  });

  it("fails as NO_CHANGED_CHIP when Code's page from the Code page step stays open over the seed", async () => {
    const studio = studioWithChip({ libraryOnRail: false });
    const outcome = await codeChangedChip.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_CHANGED_CHIP" });
    expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  });

  it("fails as NO_FILE_ROW when Changed shows no row for Writer's file", async () => {
    const studio = studioWithChip({ rowShows: false });
    const outcome = await codeChangedChip.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_FILE_ROW" });
    expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  });

  it("fails as NO_CODE_IN_RAIL without Code on the rail, and removes the review again", async () => {
    const studio = studioWithChip({ codeOnRail: false });
    const outcome = await codeChangedChip.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_CODE_IN_RAIL" });
    expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  });

  it("fails as NO_CHANGED_CHIP when the chip doesn't count the one file, without picking it", async () => {
    const studio = studioWithChip({ chipCounts: false });
    const outcome = await codeChangedChip.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_CHANGED_CHIP" });
    expect(studio.clicks).not.toContain(reviewWords.changedChip.text);
    expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  });

  it("fails as NO_REVIEW_BAR without Accept file in the pane, and removes the review again", async () => {
    const studio = studioWithChip({ barShows: false });
    const outcome = await codeChangedChip.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_REVIEW_BAR" });
    expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  });

  describe("the parts it reads", () => {
    it("clicks Code on the rail, not a button of that name elsewhere", () => {
      expect(placeNamed(codeWords.railEntry.text)).toContain("@aria-label='Apps'");
    });

    const { acceptFile, ...inList } = parts;
    it.each(Object.entries(inList))(
      "finds %s under Code's list column by its title",
      (_, xpath) => {
        expect(xpath).toContain(`.//h1[normalize-space(.)='${codeWords.title.text}']`);
      },
    );

    it("finds acceptFile in the content pane of the active tab's page, beside the window's list column", () => {
      expect(acceptFile).toMatch(
        /^\/\/div\[@data-tab-page and not\(@hidden\)\]\/\/\*\[@data-pane='content'\]/,
      );
    });
  });
});
