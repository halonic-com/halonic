import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, xpathString } from "../screen.ts";
import type { WindowSize } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { codeWords } from "./code-page-parts.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { placesNav, railNav } from "./rail-current.ts";
import { inWideWindow } from "./wide-window.ts";

/** A window as narrow as a phone: under 600px Studio shows the phone layout (`PHONE_MAX_WIDTH`). */
export const phoneWindow: WindowSize = { width: 480, height: 800 };

/** From this width on, Studio shows the desktop layout, with no bottom navigation. */
const phoneBelowWidth = 600;

/**
 * The rail's entries the phone's bottom navigation doesn't have (`shell.phone-bars`), in the
 * rail's order: the ones More lists while the rail shows them.
 */
const underMore = [codeWords.railEntry.text, screenText.library.text, screenText.changes.text];

/** How long the More page may take to show after its tab's tap. */
const showWaitMs = 10_000;

/** The bottom navigation's More tab, a link in the `nav` named "Places". */
const moreTab = `${placesNav}//a[contains(normalize-space(), ${xpathString(screenText.more.text)})]`;

/** The More page's list (`more-page.tsx`), and one of its rows by its place from the top. */
const moreList = `//*[@role='grid' and @aria-label=${xpathString(screenText.more.text)}]`;
const moreRows = `${moreList}//tr`;

/** The row at `position`, counted from 1, when it holds `name`. */
export function moreRow(position: number, name: string): string {
  return `(${moreRows})[${position}][contains(normalize-space(), ${xpathString(name)})]`;
}

/** An entry's button on the rail by its name, with or without a count after it. */
export function railEntryNamed(name: string): string {
  return `${railNav}//*[@aria-label=${xpathString(name)} or starts-with(@aria-label, ${xpathString(`${name}, `)})]`;
}

/**
 * The step for `shell.more-page` (HAL-21422; HAL-20673 rail flows, line 44): in the wide window it
 * reads which of Code, Library and Changes the demo's rail shows, then makes the window as narrow
 * as a phone, taps More in the bottom navigation, and reads that More's list holds those entries
 * in the rail's order, then Settings, and nothing else. The window gets its size back.
 */
export const moreFollowsRail: Step = {
  id: "more-follows-rail",
  title: "On a phone-width window, More lists the rail's other entries in its order, then Settings",
  requirements: ["shell.more-page"],
  run: (context) => inWideWindow(context, () => readsMore(context)),
};

async function readsMore(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  const shown: string[] = [];
  for (const name of underMore) {
    if ((await context.driver.count(railEntryNamed(name))) > 0) shown.push(name);
  }
  if (shown.length === 0) {
    const note = `The rail shows none of ${underMore.join(", ")}, so More would have nothing to follow.`;
    return { passed: false, code: "NO_RAIL_ENTRIES", note };
  }
  const narrow = await context.driver.setWindowSize(phoneWindow);
  if (narrow.width >= phoneBelowWidth) {
    const note = `The window stayed ${narrow.width} × ${narrow.height}, too wide for the phone layout.`;
    return { passed: false, code: "NO_PHONE_WINDOW", note };
  }
  if (!(await clickXPathWhenShown(context, moreTab, showWaitMs))) {
    const note = `A ${narrow.width} × ${narrow.height} window shows no "${screenText.more.text}" tab in its bottom navigation.`;
    return { passed: false, code: "NO_MORE_TAB", note };
  }
  if (!(await foundWithin(context, moreList, showWaitMs))) {
    return { passed: false, code: "NO_MORE_PAGE", note: "The More tab shows no More list." };
  }
  return rowsFollow(context, [...shown, screenText.settingsRow.text]);
}

/** Whether More's rows are `wanted`, in that order, and no others. */
async function rowsFollow(context: StepContext, wanted: readonly string[]): Promise<StepOutcome> {
  const rows = await context.driver.count(moreRows);
  const order = wanted.join(", ");
  if (rows !== wanted.length) {
    const note = `More lists ${rows} rows, where the rail gives ${wanted.length}: ${order}.`;
    return { passed: false, code: "MORE_NOT_AS_RAIL", note };
  }
  for (const [index, name] of wanted.entries()) {
    if ((await context.driver.count(moreRow(index + 1, name))) === 0) {
      const note = `More's row ${index + 1} isn't "${name}"; the rail's order gives ${order}.`;
      return { passed: false, code: "MORE_NOT_AS_RAIL", note };
    }
  }
  return { passed: true };
}
