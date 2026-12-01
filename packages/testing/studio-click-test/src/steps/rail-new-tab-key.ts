import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { keys } from "../webdriver.ts";
import { inboxOnRail, type NewTabPress, opensInNewTab } from "./rail-new-tab.ts";
import { inWideWindow } from "./wide-window.ts";

/** What {@link focusScript} answers while the focus is on the rail's Inbox. */
const onInbox = "ON_INBOX";

// Runs in the page. Finds the rail's Inbox by the XPath the step is given, moves the focus to it
// when `move` is true, as Tab does for a person on the keyboard, and answers where the focus is:
// on the Inbox, elsewhere, or that the rail shows no Inbox.
const focusScript = `
  const [xpath, move, done] = arguments;
  const first = XPathResult.FIRST_ORDERED_NODE_TYPE;
  const entry = document.evaluate(xpath, document, null, first, null).singleNodeValue;
  if (!(entry instanceof HTMLElement)) {
    done("NO_INBOX");
    return;
  }
  if (move) entry.focus();
  const active = document.activeElement;
  done(active === entry ? ${JSON.stringify(onInbox)} : "ON " + (active ? active.tagName : "nothing"));
`;

/** Where the focus is, as {@link focusScript} answers, after moving it to the Inbox when asked. */
async function focusOnInbox(context: StepContext, move: boolean): Promise<string> {
  return String(await context.driver.runAsync(focusScript, [inboxOnRail, move]));
}

/** The keyboard's new-tab press: the focus on the rail's Inbox, then Ctrl Enter. */
const ctrlEnter: NewTabPress = {
  name: "Ctrl Enter",
  plain: "Enter",
  make: async (context) => {
    const focus = await focusOnInbox(context, true);
    if (focus !== onInbox) {
      const note = `The focus couldn't be moved to the rail's Inbox (${focus}).`;
      return { passed: false, code: "INBOX_NOT_FOCUSED", note };
    }
    const refused = await context.driver.pressKeys([keys.control, keys.enter]).then(
      () => undefined,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    if (refused === undefined) return undefined;
    const note = `Ctrl Enter couldn't be pressed on the rail's Inbox (${refused}).`;
    return { passed: false, code: "KEYS_REFUSED", note };
  },
  afterwards: async (context): Promise<StepOutcome> => {
    const focus = await focusOnInbox(context, false);
    if (focus === onInbox) return { passed: true };
    const note = `After Ctrl Enter the focus left the rail's Inbox (${focus}).`;
    return { passed: false, code: "FOCUS_LEFT_INBOX", note };
  },
};

/**
 * The step for the rail's new-tab key (HAL-22641): with the active tab on Runs and no tab on the
 * Inbox, the focus goes to the rail's Inbox and Ctrl Enter adds one tab, on the Inbox, right after
 * the active tab; the active tab stays the one it was and the focus stays on the rail's Inbox. It
 * is the Ctrl-click step's flow (`rail-new-tab.ts`) with the press made on the keyboard, in the
 * installed app's own browser engine, which decides what Ctrl Enter does to a button. The step
 * then closes the new tab, so the window keeps the tabs it had.
 */
export const railNewTabKey: Step = {
  id: "rail-new-tab-key",
  title: "Ctrl Enter on the rail's Inbox opens it in a new tab next to the active one",
  requirements: ["shell.rail-new-tab-key", "kit.rail-button-new-tab-key"],
  run: (context) => inWideWindow(context, () => opensInNewTab(context, ctrlEnter)),
};
