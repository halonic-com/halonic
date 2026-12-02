import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin } from "../screen.ts";
import {
  acceptFileButton,
  removeReview,
  reviewedFile,
  reviewWords,
  seedReview,
} from "./file-review-seed.ts";
import { codeOnRail, failure, waitForCount } from "./files-kit.ts";
import { filesTreeParts } from "./files-tree-parts.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long a part may take to show, the tree its rows included. */
const showWaitMs = 30_000;

/**
 * The file's review bar (HAL-21350): a review record for Writer's file, seeded through the
 * shell, then Code's tree opens the file, whose content pane shows the bar with Accept file.
 * Accept file decides the change, so the bar goes and the demo has nothing left to review.
 */
export const fileReviewBar: Step = {
  id: "file-review-bar",
  title: "A file with the assistant's changes to review shows its review bar",
  requirements: ["files.ui.file-review", "studio.workspace-file-review"],
  run: (context) => inWideWindow(context, () => seedsThenOpensCode(context)),
};

async function seedsThenOpensCode(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // Step 84 leaves Writer's file open in Code's pane, which reads the review when Code's page
  // opens, and a record the page script writes tells it nothing: a click on the open file's row
  // reads nothing again. So Library closes Code's page, and Code opens it after the seed (HAL-22861).
  await openLibrary(context);
  return withSeededReview(context, async () => {
    if (!(await clickXPathWhenShown(context, codeOnRail, showWaitMs))) {
      return failure(context, "NO_CODE_IN_RAIL", "Code isn't on the rail.");
    }
    return showsReviewBar(context);
  });
}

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
  // Code's click mounts its list column, which shows a skeleton in the field's place till its
  // tree has loaded (HAL-21448). Without the field there is no row to find either.
  if (!(await foundWithin(context, filesTreeParts.search, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", "Code's list column shows no search field.");
  }
  await context.driver.type(filesTreeParts.search, reviewedFile.search);
  const row = filesTreeParts.fileRowsHolding(reviewedFile.name);
  if (!(await clickXPathWhenShown(context, row, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", `No row for ${reviewedFile.path}.`);
  }
  return acceptsFile(context, acceptFileButton);
}
