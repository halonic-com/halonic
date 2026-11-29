import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, lastWords, placeNamed, waitForText } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** The active tab's page; the window keeps earlier tabs' pages mounted but hidden. */
const activePage = "//div[@data-tab-page and not(@hidden)]";

/** The parts of Messenger in Studio's window the step reads. */
export const messengerInStudioParts = {
  /** Messenger's content pane in the active tab's page. */
  pane: `${activePage}//*[@data-part='content-pane']`,
  /** The window's list column while it holds Messenger's list (`shell.rail-entry-page`). */
  windowColumn: "//*[@data-place-list='messenger']",
  /** A list of chats the page draws itself, which would be a second list column. */
  listInPage: `${activePage}//nav[@data-messenger-chats]`,
} as const;

/** How long the rail may take to show Messenger, and its page, a lazy view, to draw its pane. */
const showWaitMs = 30_000;

/**
 * The step for Messenger inside Studio's window (HAL-21060): in a 1280 × 800 window it clicks
 * Messenger on the rail and reads that its page opened, that the window's list column is
 * Messenger's, and that the page draws no list of chats of its own, so the window has one list
 * column (`messenger.framed-list`). Messenger's list takes the places' room in the column, so the
 * step opens Library again at its end, for the steps that look for the places.
 */
export const messengerInStudio: Step = {
  id: "messenger-in-studio",
  title: "Messenger opens from the rail, with one list column in a wide window",
  requirements: ["messenger.rail-entry", "messenger.framed-list", "shell.rail-entry-page"],
  run: (context) => inWideWindow(context, () => opensMessenger(context)),
};

async function opensMessenger(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  const rail = placeNamed(screenText.messenger.text);
  if (!(await clickXPathWhenShown(context, rail, showWaitMs))) {
    // The rail shows Messenger only for a folder with items (`messenger.rail-entry`).
    const { text } = await waitForText(context, 0, () => undefined);
    const note = `Messenger isn't on the rail. ${lastWords(text)}`;
    return { passed: false, code: "NO_MESSENGER_IN_RAIL", note };
  }
  const outcome = await readsOneListColumn(context);
  await openLibrary(context);
  return outcome;
}

/** Reads Messenger's page, the window's list column and that the page has no list of its own. */
async function readsOneListColumn(context: StepContext): Promise<StepOutcome> {
  const { pane, windowColumn, listInPage } = messengerInStudioParts;
  if (!(await foundWithin(context, pane, showWaitMs))) {
    const note = "The rail's Messenger opened no page in Studio's window.";
    return { passed: false, code: "NO_MESSENGER_PAGE", note };
  }
  if ((await context.driver.count(windowColumn)) !== 1) {
    const note = "The window's list column doesn't hold Messenger's list.";
    return { passed: false, code: "NO_WINDOW_LIST_COLUMN", note };
  }
  const own = await context.driver.count(listInPage);
  if (own === 0) return { passed: true };
  const note = "Messenger's page draws its own list of chats beside the window's list column.";
  return { passed: false, code: "NOT_ONE_LIST_COLUMN", note };
}
