import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, pollEveryMs } from "../screen.ts";
import { WebDriverError } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { railNav } from "./rail-current.ts";
import { inWideWindow } from "./wide-window.ts";

/** Inbox's button on the icon rail, whose menu the step opens. */
export const inboxOnRail = railEntryNamed(screenText.inbox.text);

/** The rail entry menu's one item (`shell.rail-entry-window`). */
export const openInNewWindowItem = "//*[@role='menuitem'][normalize-space()='Open in new window']";

/** Inbox's own window, as the desktop shell labels it. */
export const inboxWindowLabel = "inbox";

/** The frame Inbox's window sits in on Windows (`app_frames.rs`). */
const inboxFrameExe = "Halonic Inbox.exe";

/** How long the menu, and the window it opens, may take to show. */
const windowWaitMs = 30_000;

/** The title Inbox's own window has on any workspace: "Inbox · Acme · Halonic Inbox". */
const inboxTitle = /^Inbox · .+ · Halonic Inbox$/;

/**
 * Keeps what the page logs with `console.error` in the page, once per page: a refused
 * `open_app_window` goes only to the console (`app-windows.ts`), so a step with no window says why.
 */
const watchErrorsScript = `
const [done] = arguments;
if (window.__clickTestErrors === undefined) {
  window.__clickTestErrors = [];
  const original = console.error;
  console.error = (...parts) => {
    window.__clickTestErrors.push(parts.map(String).join(" "));
    original(...parts);
  };
}
done("watching");
`;

/** What the page logged since {@link watchErrorsScript}, one entry after another. */
const loggedErrorsScript = `
const [done] = arguments;
done((window.__clickTestErrors ?? []).join(" | "));
`;

/**
 * The step for a rail entry's own window (HAL-22569, on Inbox since HAL-22694; HAL-20673 rail
 * flows, lines 37 and 39): on the workspace, a right-click on Inbox in the rail opens its menu, and
 * "Open in new window" opens Inbox's own window, titled "Inbox · <workspace> · Halonic Inbox",
 * with no rail. The same again brings that window forward and opens no second one. The step closes
 * the window after, so the desktop app doesn't reopen it at its next start. It runs in
 * {@link inWideWindow}, as the other rail steps do: in the 800 px window an earlier step leaves,
 * the narrow rail with names under the icons, the right-click landed on Code (run 46789585220).
 */
export const railEntryWindow: Step = {
  id: "rail-entry-window",
  title: "Open in new window on a rail entry opens its own window, once",
  requirements: ["shell.rail-entry-window", "studio.src-tauri.focused-apps"],
  run: (context) => inWideWindow(context, () => opensFromRail(context)),
};

async function opensFromRail(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // The Start menu shortcut steps leave Inbox's window open, and with it open the menu only
  // brings it forward, so the step would never see the window open (run 46752383805).
  await closeInboxWindow(context);
  const before = await context.driver.windowHandles();
  try {
    return await opensOneWindow(context, before.length);
  } finally {
    await closeInboxWindow(context);
  }
}

async function opensOneWindow(context: StepContext, windowsBefore: number): Promise<StepOutcome> {
  const { driver } = context;
  const first = await openFromMenu(context);
  if (first !== undefined) return first;
  const opened = await inboxWindow(context);
  if (opened === undefined) {
    return { passed: false, code: "NO_WINDOW", note: await whyNoWindow(context) };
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

/**
 * A right-click on Inbox in the rail, then "Open in new window"; an outcome only when it can't. Not
 * a click and then Shift F10: the click opens the entry's page, which takes the focus for its
 * heading, so Shift F10 never reached the entry (HAL-22695). The menu's keys have the shell's unit
 * tests.
 */
async function openFromMenu(context: StepContext): Promise<StepOutcome | undefined> {
  const { driver } = context;
  await driver.switchToWindow(context.mainWindow);
  if (!(await foundWithin(context, inboxOnRail, windowWaitMs))) {
    return { passed: false, code: "NO_INBOX_IN_RAIL", note: "The rail shows no Inbox." };
  }
  await driver.runAsync(watchErrorsScript, []);
  await driver.rightClick(inboxOnRail);
  if (!(await clickXPathWhenShown(context, openInNewWindowItem, windowWaitMs))) {
    const note = "A right-click on Inbox showed no menu with Open in new window.";
    return { passed: false, code: "NO_MENU", note };
  }
  return undefined;
}

/**
 * The note for a menu pick that opened no Inbox window: the labels of the windows that are open,
 * and what Studio's page logged, such as the shell's refusal of `open_app_window`. A window that
 * closes while the step reads the labels shows as `?`. Ends on Studio's window.
 */
async function whyNoWindow(context: StepContext): Promise<string> {
  const { driver } = context;
  const labels: string[] = [];
  for (const handle of await driver.windowHandles()) {
    labels.push((await labelOf(context, handle)) || "?");
  }
  await driver.switchToWindow(context.mainWindow);
  return `No Inbox window opened from the menu. Open windows: ${labels.join(", ")}. ${await pageLog(context)}`;
}

/** What Studio's page logged since {@link watchErrorsScript}, or why that couldn't be read. */
async function pageLog(context: StepContext): Promise<string> {
  try {
    const logged = await context.driver.runAsync(loggedErrorsScript, []);
    const errors = typeof logged === "string" && logged !== "" ? logged : "nothing";
    return `The page logged: ${errors}.`;
  } catch (error) {
    return `The page's log couldn't be read: ${error instanceof Error ? error.message : String(error)}.`;
  }
}

/**
 * The label of the window with that handle, switched to; `""` when it can't be read, such as for a
 * window that closed after the handles were listed. A call that gets no answer still throws, so
 * the step ends as `STEP_ERROR` naming it rather than waiting 120 s on each poll (HAL-22695).
 */
async function labelOf(context: StepContext, handle: string): Promise<string> {
  const { driver } = context;
  return driver
    .switchToWindow(handle)
    .then(() => driver.windowLabel())
    .catch((error: unknown) => {
      if (error instanceof WebDriverError && error.code === "no answer") throw error;
      return "";
    });
}

/** The handle of the window labelled `inbox`, once it shows; `undefined` when none does in time. */
async function inboxWindow(context: StepContext): Promise<string | undefined> {
  const { driver } = context;
  for (let read = 0; read < windowWaitMs / pollEveryMs; read += 1) {
    for (const handle of await driver.windowHandles()) {
      if (handle === context.mainWindow) continue;
      if ((await labelOf(context, handle)) === inboxWindowLabel) return handle;
    }
    await context.sleep(pollEveryMs);
  }
  return undefined;
}

/**
 * Closes Inbox's window when it is open, through its frame as its close button does, and goes back
 * to Studio's window. Not WebDriver's close: that ends only the page, the shell keeps the window,
 * and the menu then brings it forward instead of opening one (studio-preview run 46762899275).
 */
async function closeInboxWindow(context: StepContext): Promise<void> {
  await context.closeTopLevelWindows(inboxFrameExe);
  await context.driver.switchToWindow(context.mainWindow);
}
