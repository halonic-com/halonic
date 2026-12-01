import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, pollEveryMs } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { railNav } from "./rail-current.ts";

/** Inbox's button on the icon rail, whose menu the step opens. */
export const inboxOnRail = railEntryNamed(screenText.inbox.text);

/** The rail entry menu's one item (`shell.rail-entry-window`). */
export const openInNewWindowItem = "//*[@role='menuitem'][normalize-space()='Open in new window']";

/** Inbox's own window, as the desktop shell labels it. */
export const inboxWindowLabel = "inbox";

/** How long the menu, and the window it opens, may take to show. */
const windowWaitMs = 30_000;

/** The title Inbox's own window has on any workspace: "Inbox · Acme · Halonic Inbox". */
const inboxTitle = /^Inbox · .+ · Halonic Inbox$/;

/**
 * The step for a rail entry's own window (HAL-22569, on Inbox since HAL-22694; HAL-20673 rail
 * flows, lines 37 and 39): on the workspace, Shift F10 on Inbox in the rail opens its menu, and
 * "Open in new window" opens Inbox's own window, titled "Inbox · <workspace> · Halonic Inbox",
 * with no rail. The same again brings that window forward and opens no second one. The step closes
 * the window after, so the desktop app doesn't reopen it at its next start.
 */
export const railEntryWindow: Step = {
  id: "rail-entry-window",
  title: "Open in new window on a rail entry opens its own window, once",
  requirements: ["shell.rail-entry-window", "studio.src-tauri.focused-apps"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    const before = await context.driver.windowHandles();
    try {
      return await opensOneWindow(context, before.length);
    } finally {
      await closeInboxWindow(context);
    }
  },
};

async function opensOneWindow(context: StepContext, windowsBefore: number): Promise<StepOutcome> {
  const { driver } = context;
  const first = await openFromMenu(context);
  if (first !== undefined) return first;
  const opened = await inboxWindow(context);
  if (opened === undefined) {
    return { passed: false, code: "NO_WINDOW", note: "No Inbox window opened from the menu." };
  }
  await driver.switchToWindow(opened);
  const title = await driver.title();
  const railShown = (await driver.count(railNav)) > 0;
  await driver.switchToWindow(context.mainWindow);
  if (!inboxTitle.test(title)) {
    return { passed: false, code: "WRONG_TITLE", note: `The Inbox window is titled "${title}".` };
  }
  if (railShown) {
    return { passed: false, code: "RAIL_SHOWN", note: "The Inbox window shows the icon rail." };
  }
  const again = await openFromMenu(context);
  if (again !== undefined) return again;
  // A second window would show within the time the first took; the shell opens it at once.
  await context.sleep(pollEveryMs);
  const windowsAfter = (await driver.windowHandles()).length;
  if (windowsAfter === windowsBefore + 1) return { passed: true };
  const note = `${windowsBefore} windows before, ${windowsAfter} after opening Inbox twice.`;
  return { passed: false, code: "SECOND_WINDOW", note };
}

/** Shift F10 on Inbox in the rail, then "Open in new window"; an outcome only when it can't. */
async function openFromMenu(context: StepContext): Promise<StepOutcome | undefined> {
  const { driver } = context;
  await driver.switchToWindow(context.mainWindow);
  if (!(await clickXPathWhenShown(context, inboxOnRail, windowWaitMs))) {
    return { passed: false, code: "NO_INBOX_IN_RAIL", note: "The rail shows no Inbox." };
  }
  await driver.pressKeys([keys.shift, keys.f10]);
  if (!(await clickXPathWhenShown(context, openInNewWindowItem, windowWaitMs))) {
    const note = "Shift F10 on Inbox showed no menu with Open in new window.";
    return { passed: false, code: "NO_MENU", note };
  }
  return undefined;
}

/** The handle of the window labelled `inbox`, once it shows; `undefined` when none does in time. */
async function inboxWindow(context: StepContext): Promise<string | undefined> {
  const { driver } = context;
  for (let read = 0; read < windowWaitMs / pollEveryMs; read += 1) {
    for (const handle of await driver.windowHandles()) {
      if (handle === context.mainWindow) continue;
      await driver.switchToWindow(handle);
      const label = await driver.windowLabel().catch(() => "");
      if (label === inboxWindowLabel) return handle;
    }
    await context.sleep(pollEveryMs);
  }
  return undefined;
}

/** Closes Inbox's window when it is open, and goes back to Studio's window. */
async function closeInboxWindow(context: StepContext): Promise<void> {
  const { driver } = context;
  for (const handle of await driver.windowHandles()) {
    if (handle === context.mainWindow) continue;
    await driver.switchToWindow(handle);
    if ((await driver.windowLabel().catch(() => "")) === inboxWindowLabel)
      await driver.closeWindow();
  }
  await driver.switchToWindow(context.mainWindow);
}
