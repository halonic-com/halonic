import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed, xpathString } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { codeWords } from "./code-page-parts.ts";
import { acceptsFile, withSeededReview } from "./file-review.ts";
import { acceptFileButton, reviewedFile, reviewWords } from "./file-review-seed.ts";
import { failure } from "./files-kit.ts";
import { searchFiles } from "./files-tree-parts.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long the rail may take to show Code. */
const railWaitMs = 10_000;

/** How long a part may take to show, the chip's count and the tree's rows included. */
const showWaitMs = 30_000;

/**
 * Code's list column, by its "Code" title, in the window's list column, and the content pane in
 * the active tab's page: `codePageParts.list`, but read with `normalize-space(.)`, so a part under
 * the column is named by its own words, not the title's, as the fake driver names what a step clicks.
 */
const list = `//*[@data-place-list and .//h1[normalize-space(.)=${xpathString(codeWords.title.text)}]]`;
const pane = "//div[@data-tab-page and not(@hidden)]//*[@data-pane='content']";
// The chip's label reads its word, then the count with its name for screen readers.
const changedChip = `${list}//label[.//input[@type='radio'] and starts-with(normalize-space(), ${xpathString(reviewWords.changedChip.text)})]`;
const countsOne = `contains(normalize-space(), ${xpathString(reviewWords.oneFileToReview.text)})`;

/** Where the parts the Changed chip step reads are, as XPaths, in Code's list or its pane. */
export const changedChipParts = {
  /** The chip with the number for one file to review. */
  chipForOne: `${changedChip}[${countsOne}]`,
  chipRadio: `${changedChip}//input[@type='radio']`,
  search: `${list}//input[@type='search' and @aria-label=${xpathString(searchFiles.text)}]`,
  fileRow: `${list}//*[@role='treeitem' and @data-path=${xpathString(reviewedFile.path)}]`,
  acceptFile: `${pane}${acceptFileButton}`,
} as const;

/**
 * HAL-21371: Code's Changed chip. The Code page step leaves Code's page open, read before any
 * record existed, and a click on the selected Code entry does nothing, so the step opens Library
 * first. With a review record for Writer's file then seeded through the shell, Code on the rail
 * opens its page again and shows the Changed chip with "1 file to review"; Changed on and a search
 * for Writer's file show its row, which opens the file in the pane with the review bar, and Accept
 * file takes the bar away. A step that ends before that removes the record again.
 */
export const codeChangedChip: Step = {
  id: "code-changed-chip",
  title: "Code's Changed chip lists the file with the assistant's changes to review",
  requirements: ["files.code-list-changed-chip", "studio.workspace-file-review"],
  run: (context) => inWideWindow(context, () => showsChangedChip(context)),
};

async function showsChangedChip(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // The chip and the pane read the files to review when Code's page opens, and a record the
  // page script writes tells them nothing: Code's page has to open after the seed.
  await openLibrary(context);
  return withSeededReview(context, readsChangedChip);
}

async function readsChangedChip(context: StepContext): Promise<StepOutcome> {
  const parts = changedChipParts;
  if (!(await clickXPathWhenShown(context, placeNamed(codeWords.railEntry.text), railWaitMs))) {
    return failure(context, "NO_CODE_IN_RAIL", "Code isn't on the rail.");
  }
  if (!(await foundWithin(context, parts.chipForOne, showWaitMs))) {
    const { changedChip, oneFileToReview } = reviewWords;
    const said = `No "${changedChip.text}" chip with "${oneFileToReview.text}".`;
    return failure(context, "NO_CHANGED_CHIP", said);
  }
  await context.driver.click(parts.chipRadio);
  // Typing adds to what the search holds: Escape empties it first.
  await context.driver.type(parts.search, `${keys.escape}${reviewedFile.search}`);
  if (!(await clickXPathWhenShown(context, parts.fileRow, showWaitMs))) {
    return failure(context, "NO_FILE_ROW", `Changed shows no row for ${reviewedFile.path}.`);
  }
  return acceptsFile(context, parts.acceptFile);
}
