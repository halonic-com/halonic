import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed, xpathString } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { waitForCount } from "./files-kit.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";
import { activeTabXpath, tabXpath } from "./window-tabs.ts";

const inbox = screenText.inbox.text;

/** How long the rail and the strip may take to show what a click did. */
const tabWaitMs = 10_000;

/** A test for a tab on the Inbox: its name is "Inbox", alone or before ", needs you". */
const onInbox = `[@aria-label=${xpathString(inbox)} or starts-with(@aria-label, ${xpathString(`${inbox}, `)})]`;

/** The Inbox's button on the icon rail, which the step Ctrl-clicks. */
export const inboxOnRail = railEntryNamed(inbox);
/** Every tab on the Inbox in the Open tabs strip. */
export const inboxTabs = `${tabXpath}${onInbox}`;
/** The active tab, when it is on the Inbox: what a plain click on the rail's Inbox leaves. */
export const activeOnInbox = `${activeTabXpath}${onInbox}`;
/** The tab right after the active one, when it is on the Inbox: where the new tab opens. */
export const inboxAfterActive = `${activeTabXpath}/following-sibling::*[@role='tab'][1]${onInbox}`;

/**
 * One way to ask the rail's Inbox for a new tab: this step's Ctrl-click, or the key step's Ctrl
 * Enter (`rail-new-tab-key.ts`). The Changes row step makes the same two presses on a row
 * (`changes-new-tab.ts`).
 */
export interface NewTabPress {
  /** What a failing step's note calls the press, such as "Ctrl-click". */
  readonly name: string;
  /** The same press with no key held, which opens in the active tab: "click" or "Enter". */
  readonly plain: string;
  /**
   * Makes the press on the rail's Inbox, or on the row; a failing outcome when it couldn't be
   * made.
   */
  readonly make: (context: StepContext) => Promise<StepOutcome | undefined>;
  /** A check of its own once the new tab is where it belongs, before that tab is closed. */
  readonly afterwards?: (context: StepContext) => Promise<StepOutcome>;
}

/** This step's press: a Ctrl-click on the rail's Inbox. */
const ctrlClick: NewTabPress = {
  name: "Ctrl-click",
  plain: "click",
  make: async ({ driver }) => {
    const refused = await driver.ctrlClick(inboxOnRail).then(
      () => undefined,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    if (refused === undefined) return undefined;
    const note = `The rail's Inbox couldn't be Ctrl-clicked (${refused}).`;
    return { passed: false, code: "CTRL_CLICK_REFUSED", note };
  },
};

/**
 * The step for the rail's new-tab click (HAL-22416, for HAL-21419): with the active tab on Runs
 * and no tab on the Inbox, a Ctrl-click on the rail's Inbox adds one tab, on the Inbox, right
 * after the active tab, and the active tab stays the one it was. The step then closes the new tab,
 * so the window keeps the tabs it had. It runs in a wide window, which shows the strip.
 */
export const railNewTab: Step = {
  id: "rail-new-tab",
  title: "A Ctrl-click on the rail's Inbox opens it in a new tab next to the active one",
  requirements: ["shell.rail-new-tab", "kit.rail-button-new-tab"],
  run: (context) => inWideWindow(context, () => opensInNewTab(context, ctrlClick)),
};

/**
 * Leaves the Inbox for Runs, makes `press` on the rail's Inbox and reads the strip: one more tab,
 * on the Inbox, right after the active tab, which stays the active one. It closes the new tab
 * again whatever it found.
 */
export async function opensInNewTab(
  context: StepContext,
  press: NewTabPress,
): Promise<StepOutcome> {
  const { driver } = context;
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // A tab already on the Inbox is only named again, with no second tab, so the active tab leaves
  // for Runs first.
  if (!(await clickXPathWhenShown(context, placeNamed(screenText.runs.text), tabWaitMs))) {
    return { passed: false, code: "NO_RUNS_IN_RAIL", note: "The rail shows no Runs." };
  }
  if (!(await waitForCount(context, inboxTabs, (count) => count === 0))) {
    const note = `A tab still shows the Inbox after a click on Runs, so a ${press.name} would open no second one.`;
    return { passed: false, code: "INBOX_TAB_OPEN", note };
  }
  const before = await driver.count(tabXpath);
  const active = await activeTabId(context);
  if (before === 0 || active === undefined) {
    return { passed: false, code: "NO_TABS", note: "No Open tabs strip with an active tab." };
  }
  const outcome = await pressesInbox(context, press, { before, active });
  // Leaves the window with the tabs it had, for the steps after this one.
  if ((await driver.count(tabXpath)) > before && (await driver.count(inboxTabs)) > 0) {
    await driver.click(inboxTabs);
    await driver.pressKeys([keys.control, "w"]);
  }
  return outcome;
}

/**
 * Makes the press on the rail's Inbox and reads the strip: one more Inbox tab, after the active
 * one.
 */
async function pressesInbox(
  context: StepContext,
  press: NewTabPress,
  { before, active }: { readonly before: number; readonly active: string },
): Promise<StepOutcome> {
  const { driver } = context;
  if (!(await foundWithin(context, inboxOnRail, tabWaitMs))) {
    return { passed: false, code: "NO_INBOX_IN_RAIL", note: "The rail shows no Inbox." };
  }
  const notMade = await press.make(context);
  if (notMade !== undefined) return notMade;
  if (!(await waitForCount(context, tabXpath, (count) => count === before + 1))) {
    if ((await driver.count(activeOnInbox)) > 0) {
      const note = `The ${press.name} opened the Inbox in the active tab, as a plain ${press.plain} does.`;
      return { passed: false, code: "OPENED_IN_ACTIVE_TAB", note };
    }
    const note = `${press.name} on Inbox: ${before} tabs before, ${await driver.count(tabXpath)} after.`;
    return { passed: false, code: "TAB_NOT_OPENED", note };
  }
  if ((await activeTabId(context)) !== active) {
    const note = `The ${press.name} made another tab the active one; the active tab should stay.`;
    return { passed: false, code: "ACTIVE_TAB_CHANGED", note };
  }
  // The window has one tab when this runs, so "right after the active one" is also the strip's
  // end: this catches a tab opened before the active one or on another page. That the tab opens
  // beside the active one and not at the end of a longer strip is the shell's own test
  // (`tab-set.test.ts`, three tabs).
  if ((await driver.count(inboxAfterActive)) !== 1) {
    const note = "The tab right after the active one isn't on the Inbox.";
    return { passed: false, code: "INBOX_TAB_NOT_NEXT", note };
  }
  return press.afterwards === undefined ? { passed: true } : press.afterwards(context);
}

/** The active tab's id in the strip (`data-tab-id`), or undefined when no tab is active. */
export async function activeTabId(context: StepContext): Promise<string | undefined> {
  const id = await context.driver.attribute(activeTabXpath, "data-tab-id").catch(() => null);
  return id ?? undefined;
}
