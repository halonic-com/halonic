import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed, xpathString } from "../screen.ts";
import {
  acceptFileButton,
  removeReview,
  reviewedFile,
  reviewWords,
  seedReview,
} from "./file-review-seed.ts";
import { failure, inFilesView, waitForCount } from "./files-kit.ts";
import { filesTreeParts, searchFiles } from "./files-tree-parts.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long a part may take to show, the tree its rows included. */
const showWaitMs = 30_000;

/**
 * Code's list column, by its "Code" title, and the content pane beside it. The title reads
 * `normalize-space(.)`, so a part under the column is named by its own words, not the title's.
 */
const codeList = `//*[@data-pane='list' and .//h1[normalize-space(.)=${xpathString(reviewWords.codeTitle.text)}]]`;
const codePane = `${codeList}/following-sibling::*[@data-pane='content'][1]`;
const changedChip = `${codeList}//label[.//input[@type='radio'] and starts-with(normalize-space(), ${xpathString(reviewWords.changedChip.text)})]`;

/** Where the parts the Changed chip step reads are, as XPaths, in Code's list column or its pane. */
export const changedChipParts = {
  /** The chip with the number for one file to review. */
  chipForOne: `${changedChip}[contains(normalize-space(), ${xpathString(reviewWords.oneFileToReview.text)})]`,
  chipRadio: `${changedChip}//input[@type='radio']`,
  search: `${codeList}//input[@type='search' and @aria-label=${xpathString(searchFiles.text)}]`,
  fileRow: `${codeList}//*[@role='treeitem' and @data-path=${xpathString(reviewedFile.path)}]`,
  acceptFile: `${codePane}${acceptFileButton}`,
} as const;

/**
 * The file tab's review bar (HAL-21350): a review record for Writer's file, seeded through the
 * shell, then the sidebar's Files view opens the file, whose tab shows the bar with Accept file.
 * Accept file decides the change, so the bar goes and the demo has nothing left to review.
 */
export const fileReviewBar: Step = {
  id: "file-review-bar",
  title: "A file with the assistant's changes to review shows its review bar",
  requirements: ["files.ui.file-review", "studio.workspace-file-review"],
  run: (context) => inFilesView(context, () => showsReviewBar(context)),
};

/**
 * Code's Changed chip (HAL-21350): with the same seeded record, Code on the rail shows the chip
 * with "1 file to review"; Changed on and a search for Writer's file show its row, which opens the
 * file in the pane with the review bar, and Accept file takes the bar away. Code is on the rail
 * only for a folder with code in it, so until the demo has Code there the step fails as
 * `NO_CODE_IN_RAIL`, having removed the record again.
 */
export const changedChipStep: Step = {
  id: "code-changed-chip",
  title: "Code's Changed chip lists the file with the assistant's changes to review",
  requirements: ["files.code-list-changed-chip", "studio.workspace-file-review"],
  run: (context) => inWideWindow(context, () => showsChangedChip(context)),
};

/**
 * Seeds the review record, then runs `check`. A check that ends before Accept file decided the
 * change removes the record again, so the steps after it find nothing to review.
 */
async function withSeededReview(
  context: StepContext,
  check: () => Promise<StepOutcome>,
): Promise<StepOutcome> {
  const seeded = await seedReview(context);
  if (seeded !== "seeded") return failure(context, "NOT_SEEDED", `Seeding answered ${seeded}.`);
  const outcome = await check();
  if (!outcome.passed) await removeReview(context);
  return outcome;
}

function showsReviewBar(context: StepContext): Promise<StepOutcome> {
  return withSeededReview(context, async () => {
    await context.driver.type(filesTreeParts.search, reviewedFile.search);
    const row = filesTreeParts.fileRowsHolding(reviewedFile.name);
    if (!(await clickXPathWhenShown(context, row, showWaitMs))) {
      return failure(context, "NO_FILE_ROW", `No row for ${reviewedFile.path}.`);
    }
    return acceptsFile(context, acceptFileButton);
  });
}

async function showsChangedChip(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  return withSeededReview(context, () => readsChangedChip(context));
}

async function readsChangedChip(context: StepContext): Promise<StepOutcome> {
  const parts = changedChipParts;
  if (!(await clickXPathWhenShown(context, placeNamed(reviewWords.railEntry.text), 10_000))) {
    return failure(context, "NO_CODE_IN_RAIL", "Code isn't on the rail.");
  }
  if (!(await foundWithin(context, parts.chipForOne, showWaitMs))) {
    const said = `No "${reviewWords.changedChip.text}" chip with "${reviewWords.oneFileToReview.text}".`;
    return failure(context, "NO_CHANGED_CHIP", said);
  }
  await context.driver.click(parts.chipRadio);
  await context.driver.type(parts.search, reviewedFile.search);
  if (!(await clickXPathWhenShown(context, parts.fileRow, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", `Changed shows no row for ${reviewedFile.path}.`);
  }
  return acceptsFile(context, parts.acceptFile);
}

/** Clicks the bar's Accept file, and passes once the bar has gone. */
async function acceptsFile(context: StepContext, button: string): Promise<StepOutcome> {
  if (!(await clickXPathWhenShown(context, button, showWaitMs))) {
    return failure(context, "NO_REVIEW_BAR", `No "${reviewWords.acceptFile.text}" for the file.`);
  }
  if (await waitForCount(context, button, (count) => count === 0)) return { passed: true };
  return failure(context, "NOT_ACCEPTED", `"${reviewWords.acceptFile.text}" is still there.`);
}
