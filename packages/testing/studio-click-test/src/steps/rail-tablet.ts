import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { buttonLabels } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { railNav } from "./rail-current.ts";
import { inSizedWindow, type WindowSizing } from "./wide-window.ts";

/** A tablet's width (`shell.rail-tablet`), high enough for the rail's names. */
export const tabletWindow = { width: 768, height: 800 } as const;

/** The widths where the rail shows names, from the phone layout's up to the wide window's. */
const tabletWidths = { from: 600, below: 900 } as const;

/** The kit's `short` height, 36em: at it or lower the rail shows no names. */
const shortHeight = 576;

/** How long the rail may take to show its names after the window was sized. */
const showWaitMs = 5_000;

/** Every name the rail shows under an icon (`data-rail-name` in `icon-rail.tsx`). */
export const railNames = `${railNav}//*[@data-rail-name]`;

/** An entry on the rail whose name doesn't show under its icon. */
export const entryWithoutName = `${railNav}//li[.//*[@aria-label] and not(.//*[@data-rail-name])]`;

/** Settings' name under its icon at the rail's bottom. */
export const settingsName = `${railNames}[normalize-space()='${buttonLabels.settings.text}']`;

/**
 * The step for the rail at a tablet's width (`shell.rail-tablet`, HAL-22564): in a 768 × 800
 * window each entry on the rail, Settings included, shows its name under its icon. The runner's
 * screenshot comes after the window has its size back, which is 800 × 600 in the installed app, a
 * tablet's width too, so it is the rail's tablet capture.
 */
export const railTablet: Step = {
  id: "rail-tablet",
  title: "At a tablet's width the rail shows each entry's name under its icon",
  requirements: ["shell.rail-tablet"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    const sizing: WindowSizing = {
      size: tabletWindow,
      fits: (size) =>
        size.width >= tabletWidths.from &&
        size.width < tabletWidths.below &&
        size.height > shortHeight,
      code: "NO_TABLET_WINDOW",
      unfit: "not a tablet's width with room for the names",
    };
    return inSizedWindow(context, sizing, () => namesShow(context));
  },
};

async function namesShow(context: StepContext): Promise<StepOutcome> {
  if (!(await foundWithin(context, railNames, showWaitMs))) {
    return { passed: false, code: "NO_RAIL_NAMES", note: "The rail shows no name under an icon." };
  }
  const without = await context.driver.count(entryWithoutName);
  if (without > 0) {
    const note = `${without} entries on the rail show no name under their icon.`;
    return { passed: false, code: "ENTRY_WITHOUT_NAME", note };
  }
  if ((await context.driver.count(settingsName)) > 0) return { passed: true };
  const note = `Settings shows no name "${buttonLabels.settings.text}" under its icon.`;
  return { passed: false, code: "NO_SETTINGS_NAME", note };
}
