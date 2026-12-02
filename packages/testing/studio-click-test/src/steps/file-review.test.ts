import { readFile, stat } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { screenText } from "../words.ts";
import { codeWords } from "./code-page-parts.ts";
import { fileReviewBar } from "./file-review.ts";
import { acceptFileButton, removedLine, reviewedFile, reviewWords } from "./file-review-seed.ts";
import { filesTreeParts } from "./files-tree-parts.ts";

const repo = new URL("../../../../../", import.meta.url);
const fileRow = filesTreeParts.fileRowsHolding(reviewedFile.name);
const seedArgs = [reviewedFile.path, removedLine];
const library = screenText.library.text;
const code = codeWords.railEntry.text;

/** How the fake app answers: the seeding, and whether the bar shows and goes on Accept file. */
interface ReviewScript {
  readonly seeded?: string;
  readonly barShows?: boolean;
  readonly barGoes?: boolean;
  /** Whether Code's tree loads, and with it the "Search files" field. */
  readonly treeLoads?: boolean;
}

/** The demo with Code on the rail, Writer's row and its review bar. */
function studioWithReview(script: ReviewScript = {}): FakeStudio {
  const { barShows = true, barGoes = true, treeLoads = true } = script;
  const studio = fakeStudio("Acme");
  if (script.seeded !== undefined) studio.scriptAnswers.push(script.seeded);
  const bar = (shown: boolean) => studio.elements.set(acceptFileButton, shown ? 1 : 0);
  // Code's page reads the review when it opens, and step 84 leaves Writer's file open in its
  // pane, so a record seeded after Code's click shows no bar (HAL-22861).
  let seededBeforeCode = false;
  // Code's list column mounts on the rail's click and shows its field only once its tree has
  // loaded: till then a skeleton stands in its place (HAL-21448).
  button(studio, "main", library);
  button(studio, "main", code, () => {
    seededBeforeCode = studio.scripts.length > 0;
    if (treeLoads) studio.elements.set(filesTreeParts.search, 1);
  });
  button(studio, "main", fileRow, () => {
    if (!barShows || !seededBeforeCode) return;
    bar(true);
    button(studio, "main", reviewWords.acceptFile.text, () => bar(!barGoes));
  });
  return studio;
}

/** The step ran two scripts, both on Writer's file: the seed, then the remove. */
function expectSeededThenRemoved(studio: FakeStudio): void {
  expect(studio.scripts).toEqual([seedArgs, seedArgs]);
  const [seed, remove] = studio.scriptBodies;
  expect(seed).toContain('"seed" === "remove"');
  expect(remove).toContain('"remove" === "remove"');
}

verifies("studio-click-test.file-review-steps", () => {
  // The notice bell's step, which closes the demo, now runs before Changes turns history on
  // (HAL-21233), so this step is last on the demo; only the code folder step, which leaves the
  // window on another folder, comes after it (HAL-22571).
  it("comes last on the demo, after Code's Changed chip step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("file-review-bar")).toBe(ids.indexOf("code-folder-open") - 1);
  });

  describe("the file's review bar", () => {
    it("seeds the review, opens Writer's file from Code's tree and passes once Accept file takes the bar", async () => {
      const studio = studioWithReview();
      await expect(fileReviewBar.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.scripts).toEqual([seedArgs]);
      expect(studio.typed).toEqual([reviewedFile.search]);
      expect(studio.clicks).toEqual([library, code, fileRow, reviewWords.acceptFile.text]);
    });

    it("fails as NOT_SEEDED with the answer, having opened neither Code nor a file", async () => {
      const studio = studioWithReview({ seeded: "NO_DEMO_FOLDER folder_not_open" });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_SEEDED" });
      expect(outcome.note).toContain("NO_DEMO_FOLDER folder_not_open");
      expect(studio.clicks).toEqual([library]);
    });

    it("fails as NO_CODE_IN_RAIL without Code on the rail, and removes the review again", async () => {
      const studio = studioWithReview();
      studio.windows.get("main")?.buttons.delete(code);
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_CODE_IN_RAIL" });
      expectSeededThenRemoved(studio);
    });

    it("waits for the search field while Code's list column still shows its skeleton", async () => {
      const studio = studioWithReview({ treeLoads: false });
      let looks = 0;
      const count = studio.context.driver.count;
      const driver = {
        ...studio.context.driver,
        count: async (xpath: string) => {
          if (xpath === filesTreeParts.search) looks += 1;
          return count(xpath);
        },
      };
      // The field shows only once the step has looked and found none.
      const sleep = async () => {
        if (looks > 0) studio.elements.set(filesTreeParts.search, 1);
      };
      const context = { ...studio.context, driver, sleep };
      await expect(fileReviewBar.run(context)).resolves.toEqual({ passed: true });
      expect(looks).toBe(2);
      expect(studio.typed).toEqual([reviewedFile.search]);
    });

    it("fails as NO_FILE_ROW while the tree never loads, having typed nothing, and removes the review", async () => {
      const studio = studioWithReview({ treeLoads: false });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_FILE_ROW" });
      expect(outcome.note).toContain("Code's list column shows no search field.");
      expect(studio.typed).toEqual([]);
      expectSeededThenRemoved(studio);
    });

    it("fails as NO_REVIEW_BAR without Accept file, and removes the review again", async () => {
      const studio = studioWithReview({ barShows: false });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_REVIEW_BAR" });
      expectSeededThenRemoved(studio);
    });

    it("fails as NOT_ACCEPTED when the bar stays after Accept file", async () => {
      const studio = studioWithReview({ barGoes: false });
      const outcome = await fileReviewBar.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_ACCEPTED" });
    });

    it("removes the review again when a driver call throws", async () => {
      const studio = studioWithReview();
      studio.onType.set(filesTreeParts.search, () => {
        throw new Error("no such element: Search files");
      });
      await expect(fileReviewBar.run(studio.context)).rejects.toThrow("no such element");
      expectSeededThenRemoved(studio);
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
