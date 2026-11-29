import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The icon rail's `nav` (`icon-rail.tsx`) and the sidebar's (`places-list.tsx`). */
export const railNav = `//nav[@aria-label='${screenText.apps.text}']`;
export const placesNav = `//nav[@aria-label='${screenText.places.text}']`;

/**
 * The rail in the wide window (`shell.rail-current`, HAL-20944): its `nav` and the sidebar's have
 * different names. Since every entry on the demo's rail opens a page (HAL-21060), the click test
 * has no pick without a page to read; the shell's own tests check that `aria-current`.
 */
export const railCurrent: Step = {
  id: "rail-current",
  title: "The rail is named Apps, apart from the sidebar's Places",
  requirements: ["shell.rail-current"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    return inWideWindow(context, () => checkLandmarks(context));
  },
};

async function checkLandmarks(context: StepContext): Promise<StepOutcome> {
  const rails = await context.driver.count(railNav);
  const sidebars = await context.driver.count(placesNav);
  if (rails === 1 && sidebars === 1) return { passed: true };
  const note = `Found ${rails} navigation named "${screenText.apps.text}" and ${sidebars} named "${screenText.places.text}"; expected one each.`;
  return { passed: false, code: "RAIL_LANDMARKS", note };
}
