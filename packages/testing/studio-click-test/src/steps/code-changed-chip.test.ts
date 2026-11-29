import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { placeNamed } from "../screen.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { codeChangedChip, changedChipParts as parts } from "./code-changed-chip.ts";
import { codeWords } from "./code-page-parts.ts";
import { removedLine, reviewedFile, reviewWords } from "./file-review-seed.ts";

const seedArgs = [reviewedFile.path, removedLine];

/** How the fake app answers: Code on the rail, the chip's count, and the pane's review bar. */
interface ChipScript {
  readonly codeOnRail?: boolean;
  readonly chipCounts?: boolean;
  readonly barShows?: boolean;
}

/** The demo with Code on the rail, its Changed chip, Writer's row and the pane's review bar. */
function studioWithChip(script: ChipScript = {}): FakeStudio {
  const { codeOnRail = true, chipCounts = true, barShows = true } = script;
  const studio = fakeStudio("Acme");
  const bar = (shown: boolean) => studio.elements.set(parts.acceptFile, shown ? 1 : 0);
  if (codeOnRail) {
    button(studio, "main", codeWords.railEntry.text, () => {
      if (chipCounts) studio.elements.set(parts.chipForOne, 1);
    });
  }
  button(studio, "main", reviewWords.changedChip.text);
  button(studio, "main", parts.fileRow, () => {
    if (!barShows) return;
    bar(true);
    button(studio, "main", reviewWords.acceptFile.text, () => bar(false));
  });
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
      codeWords.railEntry.text,
      reviewWords.changedChip.text,
      parts.fileRow,
      reviewWords.acceptFile.text,
    ]);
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

    it.each(Object.entries(parts))("finds %s under Code's list column by its title", (_, xpath) => {
      expect(xpath).toContain(`.//h1[normalize-space(.)='${codeWords.title.text}']`);
    });
  });
});
