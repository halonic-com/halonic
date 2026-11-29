import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin } from "../screen.ts";
import {
  acceptFileButton,
  removeReview,
  reviewedFile,
  reviewWords,
  seedReview,
} from "./file-review-seed.ts";
import { failure, inFilesView, waitForCount } from "./files-kit.ts";
import { filesTreeParts } from "./files-tree-parts.ts";

/** How long a part may take to show, the tree its rows included. */
const showWaitMs = 30_000;

/**
 * The file tab's review bar (HAL-21350): a review record for Writer's file, seeded through the
 * shell, then the sidebar's Files view opens the file, whose tab shows the bar with Accept file.
 * Accept file decides the change, so the bar goes and the demo has nothing left to review.
 */
export const fileReviewBar: Step = {
  id: "file-review-bar",
  title: "A file with the assistant's changes to review shows its review bar",
  requirements: ["files.ui.file-review", "studio.workspace-file-review"],
  run: (context) => inFilesView(context, () => withSeededReview(context, showsReviewBar)),
};

/**
 * Seeds the review record, then runs `check`. A check that ends before Accept file decided the
 * change, or throws, removes the record again, so the steps after it find nothing to review.
 */
export async function withSeededReview(
  context: StepContext,
  check: (context: StepContext) => Promise<StepOutcome>,
): Promise<StepOutcome> {
  const seeded = await seedReview(context);
  if (seeded !== "seeded") return failure(context, "NOT_SEEDED", `Seeding answered ${seeded}.`);
  let passed = false;
  try {
    const outcome = await check(context);
    passed = outcome.passed;
    return outcome;
  } finally {
    if (!passed) await removeReview(context);
  }
}

/** Clicks the review bar's Accept file, and passes once the bar has gone. */
export async function acceptsFile(context: StepContext, button: string): Promise<StepOutcome> {
  if (!(await clickXPathWhenShown(context, button, showWaitMs))) {
    return failure(context, "NO_REVIEW_BAR", `No "${reviewWords.acceptFile.text}" for the file.`);
  }
  if (await waitForCount(context, button, (count) => count === 0)) return { passed: true };
  return failure(context, "NOT_ACCEPTED", `"${reviewWords.acceptFile.text}" is still there.`);
}

async function showsReviewBar(context: StepContext): Promise<StepOutcome> {
  // The switch's click mounts the Files view, which shows a skeleton in the field's place till
  // its tree has loaded (HAL-21448). Without the field there is no row to find either.
  if (!(await foundWithin(context, filesTreeParts.search, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", "The Files view shows no search field.");
  }
  await context.driver.type(filesTreeParts.search, reviewedFile.search);
  const row = filesTreeParts.fileRowsHolding(reviewedFile.name);
  if (!(await clickXPathWhenShown(context, row, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", `No row for ${reviewedFile.path}.`);
  }
  return acceptsFile(context, acceptFileButton);
}
