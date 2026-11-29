import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * The Inbox's list pane in the window's list column, where a wide window draws it
 * (`inbox.list-column`), outside every tab's page, and a list pane in the active tab's page, which
 * the Inbox no longer draws there. The window keeps earlier tabs' pages mounted but hidden, so the
 * XPath leaves those out.
 */
export const listColumnParts = {
  list: "//*[@data-place-list]//*[@data-pane='list']",
  inPage: "//div[@data-tab-page and not(@hidden)]//*[@data-pane='list']",
} as const;

/** How long the Inbox, a lazy view, may take to draw its list pane on its first show. */
const listWaitMs = 30_000;

/** The list column's widest. */
const listMaxPx = 380;

/** How far the drawn width may be off the widest: the browser rounds to whole pixels. */
const tolerancePx = 1;

/**
 * The step for `inbox.list-column` (HAL-20772, HAL-21061): in a wide window, where the window draws
 * the Inbox's list in its list column, it opens the Inbox and reads that there is one list column.
 * Studio's 800 × 600 window shows one pane at a time, so it runs in {@link inWideWindow}.
 */
export const inboxListColumn: Step = {
  id: "inbox-list-column",
  title: "In a wide window, the Inbox's list is in the window's list column, at most 380px",
  requirements: ["inbox.list-column"],
  run: (context) => inWideWindow(context, () => opensInboxColumn(context)),
};

async function opensInboxColumn(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, screenText.inbox.text))) {
    return { passed: false, code: "NO_INBOX", note: "The Inbox didn't open from Places." };
  }
  return oneListColumn(context);
}

/**
 * Passes when the Inbox's list pane is in the window's list column, wider than 0 and at most 380px
 * to a pixel, and the active tab's page draws none. A list pane that doesn't show in the window's
 * list column within 30 seconds fails as `NO_LIST_PANE`; one in the page too as
 * `TWO_LIST_COLUMNS`; another width as `LIST_COLUMN_WIDTH`, naming it.
 */
export async function oneListColumn(context: StepContext): Promise<StepOutcome> {
  // Reading a missing element throws, so the step waits for the pane first.
  if (!(await foundWithin(context, listColumnParts.list, listWaitMs))) {
    return {
      passed: false,
      code: "NO_LIST_PANE",
      note: "The window's list column shows no Inbox list.",
    };
  }
  if ((await context.driver.count(listColumnParts.inPage)) > 0) {
    return {
      passed: false,
      code: "TWO_LIST_COLUMNS",
      note: "The Inbox's page draws a list pane beside the window's list column.",
    };
  }
  const list = await context.driver.rect(listColumnParts.list);
  if (list.width > 0 && list.width <= listMaxPx + tolerancePx) return { passed: true };
  return {
    passed: false,
    code: "LIST_COLUMN_WIDTH",
    note: `The list column is ${list.width}px wide, not more than 0 and at most ${listMaxPx}px.`,
  };
}
