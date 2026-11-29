import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * The Inbox's list pane in the active tab's page, and the page it sits on, its parent. Library,
 * Changes and Code draw a `data-pane="list"` too, and the window keeps earlier tabs' pages mounted
 * but hidden, where a pane reads 0 × 0, so the XPath leaves those out.
 */
const activeList = "//div[@data-tab-page and not(@hidden)]//*[@data-pane='list']";
export const listColumnParts = { list: activeList, page: `${activeList}/..` } as const;

/** How long the Inbox, a lazy view, may take to draw its list pane on its first show. */
const listWaitMs = 30_000;

/** The list column's share of the page beside the open item. */
const listShare = 0.34;

/** The list column's widest. */
const listMaxPx = 380;

/** How far the drawn width may be off the expected one: the browser rounds to whole pixels. */
const tolerancePx = 1;

/**
 * The step for `inbox.list-column` (HAL-20772): in a wide window, where the Inbox shows its list
 * beside the open item, it opens the Inbox and reads the list pane's width against the page's.
 * Studio's 800 × 600 window shows one pane at a time, so it runs in {@link inWideWindow}.
 */
export const inboxListColumn: Step = {
  id: "inbox-list-column",
  title: "In a wide window, the Inbox's list column is 34 % of the page, at most 380px",
  requirements: ["inbox.list-column"],
  run: (context) => inWideWindow(context, () => opensInboxColumn(context)),
};

async function opensInboxColumn(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, screenText.inbox.text))) {
    return { passed: false, code: "NO_INBOX", note: "The Inbox didn't open from Places." };
  }
  return listColumnWidth(context);
}

/**
 * Reads the Inbox list pane's width and its page's, and passes when the list is 34 % of the page,
 * at most 380px, to a pixel. A list pane that doesn't show within 30 seconds fails as
 * `NO_LIST_PANE`; another width, or a page that reads 0 wide, as `LIST_COLUMN_WIDTH`, naming both
 * widths and the expected one.
 */
export async function listColumnWidth(context: StepContext): Promise<StepOutcome> {
  // Reading a missing element throws, so the step waits for the pane first.
  if (!(await foundWithin(context, listColumnParts.list, listWaitMs))) {
    return { passed: false, code: "NO_LIST_PANE", note: "The Inbox shows no list pane." };
  }
  const list = await context.driver.rect(listColumnParts.list);
  const page = await context.driver.rect(listColumnParts.page);
  const expected = Math.min(page.width * listShare, listMaxPx);
  if (page.width > 0 && Math.abs(list.width - expected) <= tolerancePx) return { passed: true };
  const want = `${Math.round(expected)}px (34 % of the page, at most ${listMaxPx}px)`;
  return {
    passed: false,
    code: "LIST_COLUMN_WIDTH",
    note: `The list column is ${list.width}px on a ${page.width}px page, not ${want}.`,
  };
}
