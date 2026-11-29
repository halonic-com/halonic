import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { pollEveryMs, waitForText, xpathString } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { feedbackText, words } from "../words.ts";
import { closesToWelcome } from "./close-workspace.ts";
import { showConnections } from "./connections.ts";
import { failure, waitForCount } from "./files-kit.ts";
import { onWorkspace, openDemo } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long the overlay, the dialog or its note may take to show or go. */
const shownWaitMs = 10_000;

/** How long the overlay may take, while the window still reads the reopened demo's connections. */
const overlayWaitMs = 30_000;

/** How long the host may take to read Paperclip again: every minute while a window is open. */
const hostReadWaitMs = 120_000;

/** How long Settings › Connections stays open before the step opens it again to list anew. */
const rowShownMs = 10_000;

/**
 * The shell's feedback commands the press calls, as `packages/studio/features/feedback` names
 * them.
 */
const feedbackCommand = { start: "plugin:feedback|start", end: "plugin:feedback|end" };

/** The shell command that brings Studio's main window forward, with the keyboard focus. */
const showMainWindow = "show_main_window";

/**
 * The windows granted {@link showMainWindow}: the focused apps'
 * (`desktop-show-main-window.json`).
 */
const focusedAppLabels = ["inbox", "messenger"];

/** The Send feedback dialog: the kit's Dialog is a native `<dialog>`, named by its `h2` title. */
export const sendFeedbackDialog = `//dialog[@open][.//h2[normalize-space()=${xpathString(feedbackText.sendTitle.text)}]]`;

/**
 * Send feedback in the main window while Studio can't reach Paperclip (HAL-21363, #7007): the
 * window's connection reaches the dialog, so its info Callout says "Studio is offline" before
 * Send. The suite drops the test Paperclip's calls, the step waits for Settings › Connections to
 * say Offline, and closes and reopens the demo, as the window reads its connections when the shown
 * folder changes. Ctrl+Shift+F shows the overlay, Enter takes the whole window, and Esc closes the
 * dialog. Paperclip comes back, and once the row says Connected the demo is reopened once more, so
 * Disconnect after it finds the connection online.
 */
export const feedbackOffline: Step = {
  id: "feedback-offline",
  title: "Send feedback says Studio is offline while Paperclip can't be reached",
  requirements: [
    "feedback.in-app",
    "feedback.overlay",
    "feedback.send-states",
    "studio.feedback-window",
  ],
  needs: ["connect-paperclip"],
  run: (context) => inWideWindow(context, () => whileOffline(context)),
};

/**
 * Checks the offline note with the test Paperclip out of reach, and gives it back after. A
 * restarted app opens on Welcome, which has no Settings, so the demo is opened first, while
 * Paperclip can still be reached for its sign-in to come back.
 */
async function whileOffline(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  context.setPaperclipReachable(false);
  const outcome = await offlineThenNote(context).finally(() => context.setPaperclipReachable(true));
  const back = await onlineAgain(context);
  return outcome.passed ? back : outcome;
}

/**
 * Waits for the host to find Paperclip gone, then reads the note. The host says so only after a
 * read of Paperclip failed, and it reads every minute while a window is open: the demo reopened at
 * once still found the connection online (studio-preview run 46216050641).
 */
async function offlineThenNote(context: StepContext): Promise<StepOutcome> {
  if (!(await untilRowSays(context, words.offline))) {
    const said = `Settings › Connections never said ${words.offline} with Paperclip out of reach.`;
    return failure(context, "NOT_OFFLINE", said);
  }
  const reopened = await reopenDemo(context);
  return reopened.passed ? offlineNote(context) : reopened;
}

/**
 * Waits for the host to reach Paperclip again, so Disconnect after it finds the connection
 * online.
 */
async function onlineAgain(context: StepContext): Promise<StepOutcome> {
  if (!(await untilRowSays(context, words.connected))) {
    const said = `Settings › Connections never said ${words.connected} again with Paperclip back.`;
    return failure(context, "NOT_ONLINE_AGAIN", said);
  }
  return reopenDemo(context);
}

/**
 * Opens Settings › Connections until its row shows `chip`, for at most {@link hostReadWaitMs}, and
 * closes it each time: the section lists the connections as it opens.
 */
export async function untilRowSays(context: StepContext, chip: string): Promise<boolean> {
  for (let waited = 0; waited < hostReadWaitMs; waited += rowShownMs) {
    if (!(await showConnections(context))) return false;
    const row = await waitForText(context, rowShownMs, (text) =>
      text.includes(chip) ? true : undefined,
    );
    await context.driver.pressKeys([keys.escape]);
    if (row.value === true) return true;
  }
  return false;
}

/** Closes the demo to Welcome and opens it again, so the window reads its connections anew. */
async function reopenDemo(context: StepContext): Promise<StepOutcome> {
  const closed = await closesToWelcome(context);
  return closed.passed ? openDemo(context) : closed;
}

/** Opens Send feedback for the whole window and reads its offline note, then closes it. */
export async function offlineNote(context: StepContext): Promise<StepOutcome> {
  const { offlineTitle, offlineText } = feedbackText;
  await focusMainWindow(context);
  if (!(await shortcutUntilOverlay(context))) {
    const said = `Ctrl+Shift+F showed no selection overlay; ${await whyNoOverlay(context)}`;
    return failure(context, "NO_OVERLAY", said);
  }
  if (!(await enterUntilDialog(context))) {
    return failure(context, "NO_SEND_DIALOG", "Enter on the overlay opened no Send feedback.");
  }
  const note = await waitForText(context, shownWaitMs, (text) =>
    text.includes(offlineTitle.text) && text.includes(offlineText.text) ? true : undefined,
  );
  if (note.value === undefined) {
    return failure(context, "NO_OFFLINE_NOTE", "Send feedback has no Studio is offline note.");
  }
  await context.driver.pressKeys([keys.escape]);
  if (await waitForCount(context, sendFeedbackDialog, (count) => count === 0)) {
    return { passed: true };
  }
  return failure(context, "SEND_DIALOG_STAYED", "Esc left Send feedback open.");
}

/**
 * Presses Ctrl+Shift+F until the selection overlay shows, for at most {@link overlayWaitMs}. The
 * window lets the shortcut through until it has read the reopened demo's connections, and that
 * read waits on the host, which can't reach Paperclip now. A press only while no overlay shows, as
 * one while it shows would end the feedback; one while the still is being taken goes unheard.
 */
async function shortcutUntilOverlay(context: StepContext): Promise<boolean> {
  const { dragHint } = feedbackText;
  for (let waited = 0; waited <= overlayWaitMs; waited += pollEveryMs) {
    const text = await context.driver.pageText().catch(() => "");
    if (text.includes(dragHint.text)) return true;
    await context.driver.pressKeys([keys.control, keys.shift, "f"]);
    await context.sleep(pollEveryMs);
  }
  return false;
}

/**
 * Gives Studio's main window the system's focus, which the shell asks before it takes a still:
 * the Inbox, Messenger and Ask windows the earlier steps opened stay open, and one of them holds
 * it, so the press was refused as `not_focused` (studio-preview run 46213182788). WebDriver can't
 * focus a window, but Inbox and Messenger may call `show_main_window`, as their Open Halonic does.
 * With neither open, the main window keeps whatever focus it has.
 */
export async function focusMainWindow(context: StepContext): Promise<void> {
  const { driver } = context;
  const handles = await driver.windowHandles().catch(() => []);
  for (const handle of handles.filter((each) => each !== context.mainWindow)) {
    await driver.switchToWindow(handle);
    const label = await driver.windowLabel().catch(() => "");
    if (!focusedAppLabels.includes(label)) continue;
    const refusal = await driver.shellRefusal(showMainWindow).catch(String);
    if (refusal === "") break;
  }
  await driver.switchToWindow(context.mainWindow);
}

/**
 * Why the shortcut showed no overlay, for the note: the windows open, by label, and what the shell
 * answers the press's own call, which the page only logs (`not_focused` when another window holds
 * the system's focus, `unavailable` when no still can be taken). A still the call did take is let
 * go again.
 */
async function whyNoOverlay(context: StepContext): Promise<string> {
  const { driver } = context;
  const handles = await driver.windowHandles().catch(() => []);
  const labels: string[] = [];
  for (const handle of handles) {
    await driver.switchToWindow(handle);
    labels.push((await driver.windowLabel().catch(() => "")) || "?");
  }
  await driver.switchToWindow(context.mainWindow);
  const refusal = await driver
    .shellRefusal(feedbackCommand.start)
    .catch((error: unknown) => `no answer (${String(error)})`);
  if (refusal === "") await driver.shellRefusal(feedbackCommand.end).catch(() => "");
  const answered = refusal === "" ? "took a still" : `refused it as ${refusal}`;
  return `windows open: ${labels.join(", ")}; called again, the shell ${answered}.`;
}

/**
 * Presses Enter until Send feedback shows, for at most {@link shownWaitMs}: the overlay's key
 * listener comes with React's effects, so a press as it is drawn can go unheard.
 */
async function enterUntilDialog(context: StepContext): Promise<boolean> {
  for (let waited = 0; waited <= shownWaitMs; waited += pollEveryMs) {
    await context.driver.pressKeys([keys.enter]);
    if ((await context.driver.count(sendFeedbackDialog).catch(() => 0)) > 0) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}
