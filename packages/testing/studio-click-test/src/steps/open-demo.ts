import type { StepContext, StepOutcome } from "../runner.ts";
import {
  clickOrWhyNot,
  clickPlaceWhenShown,
  clickWhenShown,
  lastWords,
  placesList,
  pollEveryMs,
  waitForText,
} from "../screen.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels, closeSettingsLabel, errorCodeIn, screenText, words } from "../words.ts";

/** How long Studio may take to start its engine on a fresh profile (the WSL import included). */
export const startWaitMs = 5 * 60_000;

/**
 * Opens the demo from Welcome. Welcome keeps Open demo off until the engine
 * runs, so a click that lands is itself the first sign the engine started.
 */
export async function openDemo(context: StepContext): Promise<StepOutcome> {
  return openDemoUnless(context, async () => false);
}

/**
 * Clicks Open demo once it turns on, as {@link openDemo} does, but stops waiting as soon as
 * `onWorkspaceAlready` answers true, which it is asked after each click that didn't land.
 */
async function openDemoUnless(
  context: StepContext,
  onWorkspaceAlready: () => Promise<boolean>,
): Promise<StepOutcome> {
  const { openDemo, trust } = buttonLabels;
  let whyNot = "never tried";
  for (let waited = 0; waited < startWaitMs; waited += pollEveryMs) {
    // One try per read: a click that doesn't land waits one poll before the next.
    const failed = await clickOrWhyNot(context, openDemo.text, 0);
    if (failed === undefined) {
      // The trust check shows only for a workspace with runnable files; no dialog is fine.
      await clickWhenShown(context, trust.text, 20_000);
      return closeSandboxOnboarding(context);
    }
    whyNot = failed;
    if (await onWorkspaceAlready()) return { passed: true };
  }
  const { text } = await waitForText(context, 0, () => undefined);
  const seen = text === "" ? "" : ` Screen: ${lastWords(text)}`;
  return {
    passed: false,
    code: errorCodeIn(text) ?? "ENGINE_NOT_STARTED",
    note: `${openDemo.text} never turned on (last click: ${whyNot}).${seen}`,
  };
}

/** How long the first-start sandbox modal may take: it waits for the host's trust check. */
const onboardingWaitMs = 20_000;
// The modal shows once per profile, so only the run's first demo waits for it.
let onboardingLooked = false;

/** The page's mark that the modal showed once on this profile (`sandbox-choice-store.ts`). */
const onboardingShownScript = `const done = arguments[arguments.length - 1];
  done(window.localStorage.getItem("halonic.sandbox-onboarding.shown") !== null);`;

/**
 * Closes the first-start sandbox modal with Escape when it shows (`settings.sandbox-onboarding`).
 * On a fresh profile it covers the window once; Escape chooses nothing, so the steps after it find
 * the sandbox as before. The page writes its mark as it opens the modal, so with the mark the step
 * reads the screen once without waiting: a modal on it is this start's (HAL-21233), and none means
 * an earlier start showed it. Without the mark, not showing within the wait is fine too: the app
 * doesn't offer the sandbox.
 */
async function closeSandboxOnboarding(context: StepContext): Promise<StepOutcome> {
  if (onboardingLooked) return { passed: true };
  onboardingLooked = true;
  const seen = await context.driver.runAsync(onboardingShownScript, []).catch(() => false);
  const title = screenText.sandboxOnboarding.text;
  const shown = await waitForText(context, seen === true ? 0 : onboardingWaitMs, (read) =>
    read.includes(title) ? true : undefined,
  );
  if (shown.value === undefined) return { passed: true };
  await context.driver.pressKeys([keys.escape]);
  const gone = await waitForText(context, 5_000, (read) =>
    read.includes(title) ? undefined : true,
  );
  if (gone.value !== undefined) return { passed: true };
  return {
    passed: false,
    code: "SANDBOX_ONBOARDING_STAYS",
    note: `Escape didn't close the sandbox modal. Screen: ${lastWords(gone.text)}`,
  };
}

/**
 * Puts the main window on a workspace: a restarted app opens on Welcome
 * (run 45665141501), where Settings isn't, so a step after a restart opens
 * the demo again first. The start may reopen that workspace itself while Welcome shows, so the
 * window's Places rail showing ends the wait as well.
 */
export async function onWorkspace(context: StepContext): Promise<StepOutcome> {
  await context.driver.switchToWindow(context.mainWindow);
  const { text } = await waitForText(context, 30_000, (read) =>
    read.trim() === "" ? undefined : read,
  );
  if (!text.includes(buttonLabels.openDemo.text)) return { passed: true };
  // Welcome shows while the start reopens the workspace the window showed
  // (`workspace.reopen-gives-way`), and that reopen can take Welcome away before Open demo turns
  // on (run 46601514353), so the window's Places rail showing ends the wait too (HAL-21233).
  return openDemoUnless(context, async () => (await context.driver.count(placesList)) > 0);
}

/**
 * Puts the main window on a workspace with no Settings over it. Connect Paperclip leaves Settings
 * open on Connections, and that modal dialog keeps the switcher and the tabs strip from being
 * clicked (HAL-19005), so a step that needs them closes it first with its ×. No Settings is fine.
 */
export async function onWorkspaceWithoutSettings(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  await clickWhenShown(context, closeSettingsLabel, 2_000);
  return { passed: true };
}

/**
 * Opens Settings › Connections from a workspace and returns whether Settings
 * opened. Settings is a row in the Places list, which the ☰ Places button
 * opens (run 45675354530), unless that list or Settings is open already.
 */
export async function openConnections(context: StepContext): Promise<boolean> {
  if (!(await openSettings(context))) return false;
  await clickWhenShown(context, words.connectionsSection, 10_000);
  return true;
}

/**
 * Opens a section of Settings, such as Appearance, by its row, and returns
 * whether the row was clicked. A Settings left open by an earlier step is
 * used as it is: the main window's Places button is behind it.
 */
export async function openSettingsSection(context: StepContext, row: string): Promise<boolean> {
  if (await clickWhenShown(context, row, 2_000)) return true;
  if (!(await openSettings(context))) return false;
  return clickWhenShown(context, row, 10_000);
}

async function openSettings(context: StepContext): Promise<boolean> {
  return openPlace(context, buttonLabels.settings.text);
}

/**
 * Opens a place, such as Inbox, from the Places list unless the list shows already. The place is
 * clicked inside the list, not anywhere on the page (HAL-19099).
 */
export async function openPlace(context: StepContext, name: string): Promise<boolean> {
  return (
    (await clickPlaceWhenShown(context, name, 2_000)) ||
    ((await clickWhenShown(context, screenText.places.text, 10_000)) &&
      (await clickPlaceWhenShown(context, name, 10_000)))
  );
}

/**
 * Closes the dialogs an earlier step left open, such as Settings after
 * Connect Paperclip, which cover the Places button (run 45700568549).
 */
export async function closeDialogs(context: StepContext): Promise<void> {
  for (let tries = 0; tries < 3; tries += 1) {
    const open = await context.driver.count(openDialog).catch(() => 0);
    if (open === 0) return;
    await context.driver.pressKeys([keys.escape]);
    await context.sleep(500);
  }
}

/** An open dialog: the kit's are native `<dialog>` elements, with no role unless an alert. */
export const openDialog = "//dialog[@open]";
