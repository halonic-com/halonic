import type { TextInFile } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickWhenShown, foundWithin, lastWords, waitForText, xpathString } from "../screen.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

const changesWordsFile = "packages/studio/features/source-control/src/changes-words.ts";

/**
 * The words the step reads. No words entry point exports these, so `changes-plain-lists.test.ts`
 * checks each is still in its file.
 */
export const changesWords = {
  place: { text: "Changes", file: "packages/studio/shell/src/points/frame.ts" },
  since: { text: "Since your last version", file: changesWordsFile },
  turnOnHistory: { text: "Turn on history", file: changesWordsFile },
  noGit: { text: "Halonic needs git to keep versions.", file: changesWordsFile },
  loadFailed: { text: "Couldn't load changes", file: changesWordsFile },
} as const satisfies Record<string, TextInFile>;

/**
 * The list of changes in the window's list column, where a wide window draws it
 * (`source-control.list-column`), outside every tab's page.
 */
export const changesSection = `//*[@data-place-list]//section[@aria-label=${xpathString(changesWords.since.text)}]`;

/** Where the step measures: the list's heading and its first row's content. */
export const changesListParts = {
  heading: `${changesSection}//h2[starts-with(normalize-space(), ${xpathString(changesWords.since.text)})]`,
  firstRow: `(${changesSection}//tr[@data-row-id]//*[@role='gridcell'])[1]/*[1]`,
} as const;

/** How long the Changes page may take to read the folder and list its changes. */
const listWaitMs = 30_000;

/** The kit's plain row: at least 56px high, its content 12px in (`kit.plain-row-size`). */
const rowMinPx = 56;
const plainInset = "12px";
/** How far the heading's words may sit from the rows' on screen, for subpixel rounding. */
const tolerancePx = 1;

/**
 * The step for `source-control.plain-lists` (HAL-21397): in a wide window it opens Changes from
 * Places. The demo keeps no history, so it turns history on first, which runs `git init` and makes
 * no version: every demo file is then a change. It reads the first row and the heading over it.
 */
export const changesPlainLists: Step = {
  id: "changes-plain-lists",
  title: "Changes lists plain rows, with the heading at the rows' 12px inset",
  requirements: ["source-control.plain-lists", "kit.plain-row-size", "kit.list-plain-edges"],
  run: (context) => inWideWindow(context, () => opensChanges(context)),
};

async function opensChanges(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, changesWords.place.text))) {
    return { passed: false, code: "NO_CHANGES", note: "Changes didn't open from Places." };
  }
  const listed = await listWithHistory(context);
  if (!listed.passed) return listed;
  return plainListLook(context);
}

/**
 * Turns history on when the page offers it, then waits for a changed row. Fails as `NO_GIT` or
 * `CHANGES_LOAD_FAILED` on those lines, and as `NO_CHANGED_ROWS` when no row shows in time.
 */
export async function listWithHistory(context: StepContext): Promise<StepOutcome> {
  const shown = await waitForText(context, listWaitMs, (text) => {
    if (text.includes(changesWords.noGit.text)) return "NO_GIT";
    if (text.includes(changesWords.loadFailed.text)) return "CHANGES_LOAD_FAILED";
    if (text.includes(changesWords.turnOnHistory.text)) return "off";
    return text.includes(changesWords.since.text) ? "on" : undefined;
  });
  if (shown.value === "NO_GIT" || shown.value === "CHANGES_LOAD_FAILED") {
    return { passed: false, code: shown.value, note: lastWords(shown.text) };
  }
  if (shown.value === "off") await clickWhenShown(context, changesWords.turnOnHistory.text, 5_000);
  if (await foundWithin(context, changesListParts.firstRow, listWaitMs)) return { passed: true };
  const text = await context.driver.pageText().catch(() => "");
  return { passed: false, code: "NO_CHANGED_ROWS", note: `No changed row. ${lastWords(text)}` };
}

/**
 * Passes when the first row is at least 56px high with its content 12px in, and the heading's
 * words start at the same place on screen, to a pixel. Fails as `PLAIN_ROW_SIZE` or
 * `HEADING_INSET`, naming what it read.
 */
export async function plainListLook(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  const rowHeight = await driver.cssValue(changesListParts.firstRow, "height");
  const rowInset = await driver.cssValue(changesListParts.firstRow, "padding-left");
  if (Number.parseFloat(rowHeight) < rowMinPx || rowInset !== plainInset) {
    const note = `The first row is ${rowHeight} high and starts ${rowInset} in, not at least ${rowMinPx}px and ${plainInset}.`;
    return { passed: false, code: "PLAIN_ROW_SIZE", note };
  }
  if ((await driver.count(changesListParts.heading)) === 0) {
    return { passed: false, code: "HEADING_INSET", note: "The list has no heading." };
  }
  const headingStart = await contentStart(context, changesListParts.heading);
  const rowStart = await contentStart(context, changesListParts.firstRow);
  if (Math.abs(headingStart - rowStart) > tolerancePx) {
    const note = `The heading's words start at ${headingStart}px on screen and the rows' at ${rowStart}px.`;
    return { passed: false, code: "HEADING_INSET", note };
  }
  return { passed: true };
}

/**
 * Where an element's content starts on screen: its left edge plus its `padding-left`. Comparing
 * paddings alone would pass a heading whose box sits off the rows' box.
 */
async function contentStart(context: StepContext, xpath: string): Promise<number> {
  const rect = await context.driver.rect(xpath);
  const padding = await context.driver.cssValue(xpath, "padding-left");
  return rect.x + Number.parseFloat(padding);
}
