import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The icon rail, a `nav` named "Apps" (`icon-rail.tsx`). */
const iconRail = "//nav[@aria-label='Apps']";

/** The rail's Inbox button named with a waiting count, such as "Inbox, 1 waiting". */
const inboxWithCount = `${iconRail}//*[starts-with(@aria-label, '${screenText.inbox.text}, ') and contains(@aria-label, '${screenText.railWaiting.text}')]`;

/** The rail's Inbox button by its name alone, as it reads while nothing waits. */
const inboxAlone = `${iconRail}//*[@aria-label='${screenText.inbox.text}']`;

/** How long the folder's facts may take to count the waiting run after the window shows. */
const countWaitMs = 30_000;

/**
 * The step for `shell.rail-count` (HAL-21413): the wait card step leaves the demo's Support reply
 * waiting in the Inbox, so the rail's Inbox button carries the waiting count in its name. The rail
 * shows at the wide window's size, so it runs in {@link inWideWindow}.
 */
export const railWaitingCount: Step = {
  id: "rail-waiting-count",
  title: 'The rail\'s Inbox shows the waiting count, named "Inbox, 1 waiting"',
  requirements: ["shell.rail-count", "studio.folder-facts"],
  // The wait card step leaves the reply waiting; without it nothing waits, and the step would fail.
  needs: ["wait-card"],
  run: (context) => inWideWindow(context, () => readsRailCount(context)),
};

async function readsRailCount(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (await foundWithin(context, inboxWithCount, countWaitMs)) return { passed: true };
  if ((await context.driver.count(inboxAlone)) > 0) {
    const note = `The rail's Inbox is named "${screenText.inbox.text}" alone, though the wait card step left a reply waiting.`;
    return { passed: false, code: "NO_RAIL_COUNT", note };
  }
  return { passed: false, code: "NO_INBOX_IN_RAIL", note: "The rail shows no Inbox button." };
}
