import { readFile, stat } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { placeNamed } from "../screen.ts";
import { clickTestSteps } from "../steps.ts";
import { changedChipParts, changedChipStep, fileReviewBar } from "./file-review.ts";
import { acceptFileButton, removedLine, reviewedFile, reviewWords } from "./file-review-seed.ts";
import { filesTreeParts, sidebarSwitch } from "./files-tree-parts.ts";

const repo = new URL("../../../../../", import.meta.url);
const fileRow = filesTreeParts.fileRowsHolding(reviewedFile.name);
const seedArgs = [reviewedFile.path, removedLine];

/** How the fake app answers: the seeding, and whether the bar shows and goes on Accept file. */
interface ReviewScript {
  readonly seeded?: string;
  readonly barShows?: boolean;
  readonly barGoes?: boolean;
  readonly codeOnRail?: boolean;
  readonly chipCounts?: boolean;
}

/** The demo with the sidebar's Files switch, Code on the rail, Writer's row and its review bar. */
function studioWithReview(script: ReviewScript = {}): FakeStudio {
  const { barShows = true, barGoes = true, codeOnRail = true, chipCounts = true } = script;
  const studio = fakeStudio("Acme");
  if (script.seeded !== undefined) studio.scriptAnswers.push(script.seeded);
  const bar = (shown: boolean) => {
    studio.elements.set(acceptFileButton, shown ? 1 : 0);
    studio.elements.set(changedChipParts.acceptFile, shown ? 1 : 0);
  };
  button(studio, "main", sidebarSwitch.files.text);
  button(studio, "main", sidebarSwitch.studio.text);
  if (codeOnRail) {
    button(studio, "main", reviewWords.railEntry.text, () => {
      if (chipCounts) studio.elements.set(changedChipParts.chipForOne, 1);
    });
  }
  button(studio, "main", reviewWords.changedChip.text);
  for (const row of [fileRow, changedChipParts.fileRow]) {
    button(studio, "main", row, () => {
      if (barShows) {
        bar(true);
        button(studio, "main", reviewWords.acceptFile.text, () => bar(!barGoes));
      }
    });
  }
  return studio;
}

verifies("studio-click-test.file-review-steps", () => {
  it("come last, the review bar before the Changed chip", () => {
    expect(clickTestSteps.map((step) => step.id).slice(-2)).toEqual([
      "file-review-bar",
      "code-changed-chip",
    ]);
  });

  describe("the file tab's review bar", () => {
    it("seeds the review, opens Writer's file from Files and passes once Accept file takes the bar", async () => {
      const studio = studioWithReview();
      await expect(fileReviewBar.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.scripts).toEqual([seedArgs]);
      expect(studio.typed).toEqual([reviewedFile.search]);
      expect(studio.clicks).toEqual([
        sidebarSwitch.files.text,
        fileRow,
        reviewWords.acceptFile.text,
        sidebarSwitch.studio.text,
      ]);
    });

    it("fails as NOT_SEEDED with the answer, having opened no file", async () => {
      const studio = studioWithReview({ seeded: "NO_DEMO_FOLDER folder_not_open" });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_SEEDED" });
      expect(outcome.note).toContain("NO_DEMO_FOLDER folder_not_open");
      expect(studio.clicks).not.toContain(fileRow);
    });

    it("fails as NO_REVIEW_BAR without Accept file, and removes the review again", async () => {
      const studio = studioWithReview({ barShows: false });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_REVIEW_BAR" });
      expect(studio.scripts).toEqual([seedArgs, seedArgs]);
    });

    it("fails as NOT_ACCEPTED when the bar stays after Accept file", async () => {
      const studio = studioWithReview({ barGoes: false });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_ACCEPTED" });
    });
  });

  describe("Code's Changed chip", () => {
    it("reads the chip's one file, picks Changed, opens the file and accepts it", async () => {
      const studio = studioWithReview();
      await expect(changedChipStep.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.scripts).toEqual([seedArgs]);
      expect(studio.clicks).toEqual([
        reviewWords.railEntry.text,
        reviewWords.changedChip.text,
        changedChipParts.fileRow,
        reviewWords.acceptFile.text,
      ]);
    });

    it("fails as NO_CODE_IN_RAIL without Code on the rail, and removes the review again", async () => {
      const studio = studioWithReview({ codeOnRail: false });
      const outcome = await changedChipStep.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_CODE_IN_RAIL" });
      expect(studio.scripts).toEqual([seedArgs, seedArgs]);
    });

    it("fails as NO_CHANGED_CHIP when the chip doesn't count the one file", async () => {
      const studio = studioWithReview({ chipCounts: false });
      const outcome = await changedChipStep.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_CHANGED_CHIP" });
      expect(studio.clicks).not.toContain(reviewWords.changedChip.text);
    });

    it("clicks Code on the rail, not a button of that name elsewhere", () => {
      expect(placeNamed(reviewWords.railEntry.text)).toContain("@aria-label='Apps'");
    });
  });

  describe("the words and the demo file", () => {
    it.each(Object.values(reviewWords))('"$text" is still in $file', async ({ text, file }) => {
      await expect(readFile(new URL(file, repo), "utf8")).resolves.toContain(`"${text}"`);
    });

    it("the Acme example the demo is made from holds Writer's file", async () => {
      const found = await stat(new URL(`examples/acme/${reviewedFile.path}`, repo));
      expect(found.isFile()).toBe(true);
    });
  });
});
