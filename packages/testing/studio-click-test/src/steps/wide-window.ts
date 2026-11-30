import type { StepContext, StepOutcome } from "../runner.ts";
import type { WindowSize } from "../webdriver.ts";

/**
 * The size the Studio basics steps give the window. The installed app opens at 800 × 600, a
 * narrow window (600 to 899px, `shell.places-drawer`), where the sidebar and its workspace
 * switcher sit behind ☰ Places and the Open tabs strip folds into "1 open tab ▾" (run
 * 45731878661), so the switcher and the strip these steps check show only in a wider one.
 */
export const wideWindow: WindowSize = { width: 1280, height: 800 };

/** From this width on, Studio docks the sidebar and shows the Open tabs strip. */
const dockedFromWidth = 900;

/**
 * Runs `step` in Studio's main window (or the window `bringUp` puts the session on) at
 * {@link wideWindow}'s size, then gives the window its size back, so
 * the steps after it, which expect the narrow window, find ☰ Places where they look for it.
 * Fails as `NO_WIDE_WINDOW` when the window can't be made wide, and as `WINDOW_NOT_RESTORED`
 * when a step that passed can't give the size back. A failed step's note names the size it ran
 * in, since the runner's screenshot comes after the window is narrow again.
 */
export function inWideWindow(
  context: StepContext,
  step: () => Promise<StepOutcome>,
  // An earlier step can leave the session on another window, such as Messenger after the Start
  // menu step, and the runner may skip the step that would have switched back. A step on a
  // focused app's window, such as the Messenger's, is on it already and passes a no-op.
  bringUp: () => Promise<void> = () => context.driver.switchToWindow(context.mainWindow),
): Promise<StepOutcome> {
  const sizing: WindowSizing = {
    size: wideWindow,
    fits: (size) => size.width >= dockedFromWidth,
    code: "NO_WIDE_WINDOW",
    unfit: "too narrow for the sidebar",
  };
  return inSizedWindow(context, sizing, step, bringUp);
}

/** A size a step runs in, and how it fails when the window won't take it. */
export interface WindowSizing {
  /** The size asked for. */
  readonly size: WindowSize;
  /** Whether the size the window took is close enough for the step. */
  readonly fits: (size: WindowSize) => boolean;
  /** The failure's code when the window can't be sized, or takes a size that doesn't fit. */
  readonly code: string;
  /** Why a size that doesn't fit is no good, after "The window stayed W × H, ". */
  readonly unfit: string;
}

/**
 * Runs `step` in the main window (or the window `bringUp` puts the session on) at `sizing`'s size,
 * then gives the window its size back. Fails as `sizing.code` when the window can't be sized or
 * the size doesn't fit, and as `WINDOW_NOT_RESTORED` when a step that passed can't give the size
 * back. A failed step's note names the size it ran in, since the runner's screenshot comes after
 * the window has its size back.
 */
export async function inSizedWindow(
  context: StepContext,
  sizing: WindowSizing,
  step: () => Promise<StepOutcome>,
  bringUp: () => Promise<void> = () => context.driver.switchToWindow(context.mainWindow),
): Promise<StepOutcome> {
  const { driver } = context;
  const sized = await bringUp()
    .then(() => driver.windowSize())
    .then(async (before) => ({ before, took: await driver.setWindowSize(sizing.size) }))
    .catch(errorText);
  if (typeof sized === "string") {
    return { passed: false, code: sizing.code, note: `The window can't be sized (${sized}).` };
  }
  const { before, took } = sized;
  const restore = () => driver.setWindowSize(before).then(() => undefined, errorText);
  if (!sizing.fits(took)) {
    await restore();
    const note = `The window stayed ${took.width} × ${took.height}, ${sizing.unfit}.`;
    return { passed: false, code: sizing.code, note };
  }
  const ranIn = `It ran in a ${took.width} × ${took.height} window.`;
  const outcome = await step().catch(async (error: unknown) => {
    // A step that threw keeps its own error, with the size it ran in, since the runner's
    // screenshot comes after the restore; the runner's restart resets the window anyway.
    await restore();
    throw new Error(`${ranIn} ${errorText(error)}`, { cause: error });
  });
  const whyNot = await restore();
  if (whyNot === undefined) {
    if (outcome.passed) return outcome;
    return {
      ...outcome,
      // The size comes first: a note can end in quoted screen text with no closing mark.
      note: `${ranIn} ${outcome.note}`,
    };
  }
  const kept = `The window kept ${took.width} × ${took.height} (${whyNot}).`;
  if (outcome.passed) return { passed: false, code: "WINDOW_NOT_RESTORED", note: kept };
  return { ...outcome, note: `${outcome.note} ${kept}` };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
