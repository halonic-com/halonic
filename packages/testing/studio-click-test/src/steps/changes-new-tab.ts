import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin, xpathString } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { changesSection, changesWords, listWithHistory } from "./changes-plain-lists.ts";
import { waitForCount } from "./files-kit.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { activeTabId, type NewTabPress } from "./rail-new-tab.ts";
import { inWideWindow } from "./wide-window.ts";
import { activeTabXpath, tabXpath } from "./window-tabs.ts";

/** The demo's agent whose row the step presses: an item with a page of its own. */
const writer = screenText.writer.text;

/** How long the list may take to show Writer's row again once the new tab is closed. */
const rowWaitMs = 10_000;

/** A test for a tab on Writer: its name is "Writer", alone or before ", agent". */
const onWriter = `[@aria-label=${xpathString(writer)} or starts-with(@aria-label, ${xpathString(`${writer}, `)})]`;

/**
 * Writer's row in the Changes list, in the window's list column: the row's cell, which takes the
 * click, the focus and the keys.
 */
export const writerRow = `${changesSection}//tr[@data-row-id]//*[@role='gridcell'][starts-with(normalize-space(), ${xpathString(writer)})]`;
/** That row while the content pane shows Writer's What changed, as a plain click or Enter leaves it. */
export const writerRowOpen = `${writerRow}[@aria-current='true']`;
/** Every tab on Writer in the Open tabs strip. */
export const writerTabs = `${tabXpath}${onWriter}`;
/** The tab right after the active one, when it is on Writer: where the new tab opens. */
export const writerAfterActive = `${activeTabXpath}/following-sibling::*[@role='tab'][1]${onWriter}`;

/** What {@link focusScript} answers once the focus is on Writer's row. */
const onRow = "ON_ROW";

// Runs in the page, as the rail's key step does for the Inbox (`rail-new-tab-key.ts`). Finds
// Writer's row by the XPath the step is given, moves the focus to it, as the arrow keys do for a
// person on the keyboard, and answers where the focus is: on the row, elsewhere, or that the list
// shows no such row.
const focusScript = `
  const [xpath, done] = arguments;
  const first = XPathResult.FIRST_ORDERED_NODE_TYPE;
  const row = document.evaluate(xpath, document, null, first, null).singleNodeValue;
  if (!(row instanceof HTMLElement)) {
    done("NO_ROW");
    return;
  }
  row.focus();
  const active = document.activeElement;
  done(active === row ? ${JSON.stringify(onRow)} : "ON " + (active ? active.tagName : "nothing"));
`;

/** Why the driver couldn't do `action`, or undefined when it did. */
function refusal(action: Promise<void>): Promise<string | undefined> {
  return action.then(
    () => undefined,
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
}

/** The pointer's new-tab press: a Ctrl-click on Writer's row. */
const ctrlClick: NewTabPress = {
  name: "Ctrl-click",
  plain: "click",
  make: async ({ driver }) => {
    const refused = await refusal(driver.ctrlClick(writerRow));
    if (refused === undefined) return undefined;
    const note = `${writer}'s row in Changes couldn't be Ctrl-clicked (${refused}).`;
    return { passed: false, code: "CTRL_CLICK_REFUSED", note };
  },
};

/** The keyboard's new-tab press: the focus on Writer's row, then Ctrl Enter. */
const ctrlEnter: NewTabPress = {
  name: "Ctrl Enter",
  plain: "Enter",
  make: async ({ driver }) => {
    const focus = String(await driver.runAsync(focusScript, [writerRow]));
    if (focus !== onRow) {
      const note = `The focus couldn't be moved to ${writer}'s row in Changes (${focus}).`;
      return { passed: false, code: "ROW_NOT_FOCUSED", note };
    }
    const refused = await refusal(driver.pressKeys([keys.control, keys.enter]));
    if (refused === undefined) return undefined;
    const note = `Ctrl Enter couldn't be pressed on ${writer}'s row in Changes (${refused}).`;
    return { passed: false, code: "KEYS_REFUSED", note };
  },
};

/**
 * The step for a Changes row's new-tab click and key (HAL-22658, for HAL-21419 and HAL-22641): in
 * a wide window it opens Changes, where the demo's history is on with no version, so every demo
 * file is a change and the agent Writer has a row. A Ctrl-click on that row adds one tab, on
 * Writer, right after the active tab, which stays the active one, and the content pane keeps what
 * it shows. The step closes the new tab, moves the focus to the row and presses Ctrl Enter, which
 * must do the same, and closes that tab too, so the window keeps the tabs it had.
 */
export const changesNewTab: Step = {
  id: "changes-new-tab",
  title: "A Ctrl-click and Ctrl Enter on a Changes row each open the item in a new tab",
  requirements: ["source-control.change-list-new-tab", "source-control.change-list-new-tab-key"],
  run: (context) => inWideWindow(context, () => opensRowInNewTabs(context)),
};

async function opensRowInNewTabs(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, changesWords.place.text))) {
    return { passed: false, code: "NO_CHANGES", note: "Changes didn't open from Places." };
  }
  const listed = await listWithHistory(context);
  if (!listed.passed) return listed;
  const clicked = await opensBesideActive(context, ctrlClick);
  return clicked.passed ? opensBesideActive(context, ctrlEnter) : clicked;
}

/** What the step reads before a press, to compare with what the press leaves. */
interface BeforePress {
  /** How many tabs the strip has. */
  readonly tabs: number;
  /** The active tab's id. */
  readonly active: string;
  /** Whether the content pane already shows Writer's What changed. */
  readonly paneOnWriter: boolean;
}

/**
 * Makes `press` on Writer's row and reads the strip: one more tab, on Writer, right after the
 * active tab, which stays the active one. It closes the new tab again whatever it found, and fails
 * as `TAB_NOT_CLOSED` when an otherwise passing press leaves that tab open.
 */
async function opensBesideActive(context: StepContext, press: NewTabPress): Promise<StepOutcome> {
  const { driver } = context;
  if (!(await foundWithin(context, writerRow, rowWaitMs))) {
    const note = `Changes lists no row for ${writer}, the agent the step presses.`;
    return { passed: false, code: "NO_ITEM_ROW", note };
  }
  // The step tells the new tab by its name, so no other tab may carry it.
  if ((await driver.count(writerTabs)) > 0) {
    const note = `A tab already shows ${writer}, so the step couldn't tell a new tab from it.`;
    return { passed: false, code: "ITEM_TAB_OPEN", note };
  }
  const tabs = await driver.count(tabXpath);
  const active = await activeTabId(context);
  if (tabs === 0 || active === undefined) {
    return { passed: false, code: "NO_TABS", note: "No Open tabs strip with an active tab." };
  }
  const paneOnWriter = (await driver.count(writerRowOpen)) > 0;
  const outcome = await pressesRow(context, press, { tabs, active, paneOnWriter });
  if ((await driver.count(tabXpath)) <= tabs || (await driver.count(writerTabs)) === 0) {
    return outcome;
  }
  // Leaves the window with the tabs it had, for the next press and the steps after this one.
  await driver.click(writerTabs);
  await driver.pressKeys([keys.control, "w"]);
  if ((await waitForCount(context, tabXpath, (count) => count === tabs)) || !outcome.passed) {
    return outcome;
  }
  const note = `The tab the ${press.name} opened on ${writer} is still open after Ctrl W.`;
  return { passed: false, code: "TAB_NOT_CLOSED", note };
}

/** Makes the press on Writer's row and reads the strip and the row against `before`. */
async function pressesRow(
  context: StepContext,
  press: NewTabPress,
  before: BeforePress,
): Promise<StepOutcome> {
  const { driver } = context;
  const notMade = await press.make(context);
  if (notMade !== undefined) return notMade;
  // A plain click or Enter makes the row the current one, with its What changed in the pane.
  const openedInPane = async () => !before.paneOnWriter && (await driver.count(writerRowOpen)) > 0;
  if (!(await waitForCount(context, tabXpath, (count) => count === before.tabs + 1))) {
    if (await openedInPane()) {
      const note = `The ${press.name} opened ${writer}'s What changed in the content pane, as a plain ${press.plain} does, and no tab.`;
      return { passed: false, code: "OPENED_IN_PLACE", note };
    }
    const note = `${press.name} on ${writer}'s row: ${before.tabs} tabs before, ${await driver.count(tabXpath)} after.`;
    return { passed: false, code: "TAB_NOT_OPENED", note };
  }
  if ((await activeTabId(context)) !== before.active) {
    const note = `The ${press.name} made another tab the active one; the active tab should stay.`;
    return { passed: false, code: "ACTIVE_TAB_CHANGED", note };
  }
  if ((await driver.count(writerAfterActive)) !== 1) {
    const note = `After the ${press.name}, the tab right after the active one isn't on ${writer}.`;
    return { passed: false, code: "ITEM_TAB_NOT_NEXT", note };
  }
  if (await openedInPane()) {
    const note = `The ${press.name} opened a tab and also ${writer}'s What changed in the content pane, which should stay as it was.`;
    return { passed: false, code: "WHAT_CHANGED_OPENED", note };
  }
  return { passed: true };
}
