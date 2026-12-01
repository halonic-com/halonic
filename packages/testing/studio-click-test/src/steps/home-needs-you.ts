import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathOrWhyNot, foundWithin, lastWords, waitForText } from "../screen.ts";
import { screenText } from "../words.ts";
import { listColumnParts } from "./inbox-list-column.ts";
import { closeDialogs, onWorkspace, openPlace } from "./open-demo.ts";
import { cardWaitMs, requestReply } from "./wait-card.ts";
import { inWideWindow } from "./wide-window.ts";

/** How many rows Home's Needs you shows before "See all N in Inbox" (`inbox.home`). */
const shownRows = 3;

/** The fewest waiting items that tell a cut list from a short one. */
const fewestWaiting = 4;

/** The shown tab's page: the window keeps earlier tabs' pages mounted but hidden. */
const shownPage = "//div[@data-tab-page and not(@hidden)]";

/** Needs you's rows on Home: the list is a grid named after the section. */
export const needsYouRows = `${shownPage}//table[@role='grid' and @aria-label='Needs you']/tbody/tr`;

/** Home's "See all N in Inbox" button, whatever N is. */
export const seeAll = `${shownPage}//button[starts-with(normalize-space(), 'See all ') and contains(., ' in Inbox')]`;

/**
 * The Inbox's list, in the window's list column or, in a window too narrow for one, in the page.
 * One XPath, so the wait ends at whichever shows rather than running out on the other.
 */
export const inboxList = `${listColumnParts.list} | ${listColumnParts.inPage}`;

/** How many Support reply runs the step starts: each waits at its review step. */
const startedRuns = 4;

/** The Inbox's waiting rows in the window's list column: waiting runs stay listed. */
export const inboxRows = `${listColumnParts.list}//tbody/tr`;

/** How long one request may take to show its row before the step gives up on it. */
const startWaitMs = 60_000;

/** The N of "See all N in Inbox", or undefined when the page text has no such line. */
function waitingCount(text: string): number | undefined {
  const found = /See all (\d+) in Inbox/.exec(text);
  return found?.[1] === undefined ? undefined : Number(found[1]);
}

/**
 * Starts the Support reply runs one at a time, each confirmed by one more row in the Inbox's list
 * column (a toast closes after 10 s and only three show, so a toast count can't grow). Runs in a
 * wide window: the narrow one opens New request as a sheet with no request form.
 */
function startRuns(context: StepContext): Promise<StepOutcome> {
  return inWideWindow(context, async () => {
    // Rows already listed (step 52's run, cards a skipped Disconnect left) are no starts.
    const before = await rowsBefore(context);
    for (let run = 1; run <= startedRuns; run += 1) {
      const requested = await requestReply(context);
      if (!requested.passed) return requested;
      // One request at a time: the form drops a Send pressed while a request is starting.
      const listed = await waitUntilRows(context, before + run);
      if (!listed) {
        const { text } = await waitForText(context, 0, () => undefined);
        const note = `Request ${run} did not start: ${lastWords(text)}`;
        return { passed: false, code: "REQUEST_NOT_STARTED", note };
      }
    }
    return { passed: true };
  });
}

/** The Inbox list column step allows this long for its list; so does the count. */
const listWaitMs = 30_000;

/** The list column's loading skeleton: the kit List draws it, with no rows, while loading. */
export const inboxBusy = `${listColumnParts.list}//div[@aria-busy='true']`;

/** Whether the list column holds no loading skeleton, waiting at most `waitMs` for it to go. */
async function loaded(context: StepContext, waitMs: number): Promise<boolean> {
  const pollEveryMs = 1000;
  for (let waited = 0; waited <= waitMs; waited += pollEveryMs) {
    if ((await context.driver.count(inboxBusy)) === 0) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}

/**
 * Opens the Inbox and reads how many rows its list column holds before the first Send, once the
 * list has drawn and loaded: a skeleton shows no rows, so an early count reads 0 (HAL-22533).
 */
async function rowsBefore(context: StepContext): Promise<number> {
  await openPlace(context, screenText.inbox.text);
  await foundWithin(context, listColumnParts.list, listWaitMs);
  await loaded(context, listWaitMs);
  return context.driver.count(inboxRows);
}

/** Whether the Inbox's list column shows at least `rows` rows within the start wait. */
async function waitUntilRows(context: StepContext, rows: number): Promise<boolean> {
  const pollEveryMs = 1000;
  for (let waited = 0; waited < startWaitMs; waited += pollEveryMs) {
    if ((await context.driver.count(inboxRows)) >= rows) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}

/**
 * The step for `inbox.home` (HAL-22439): with four or more items waiting, Home's Needs you shows
 * three rows and "See all N in Inbox", with N the waiting count, and pressing it opens the Inbox.
 * Home lists only the open workspace's Inbox (waiting runs, setup items, proposals), not
 * Paperclip's cards, so the step starts four Support reply runs from New request and waits for
 * their review steps: it needs no Paperclip. It runs after Runs filters, which read the wait
 * card's run, and leaves the runs waiting.
 */
export const homeNeedsYou: Step = {
  id: "home-needs-you",
  title: "Home: Needs you shows three rows and See all N in Inbox, which opens the Inbox",
  requirements: ["inbox.home"],
  run: async (context) => {
    const workspace = await onWorkspace(context);
    if (!workspace.passed) return workspace;
    await closeDialogs(context);
    const seeded = await startRuns(context);
    if (!seeded.passed) return seeded;
    if (!(await openPlace(context, "Home"))) {
      return { passed: false, code: "NO_NEEDS_YOU", note: "No Home on the rail." };
    }
    const shown = await waitForText(context, cardWaitMs + 60_000, (text) =>
      waitingCount(text) === undefined ? undefined : true,
    );
    if (shown.value !== true) {
      const code = (await context.driver.count(needsYouRows)) > 0 ? "NO_SEE_ALL" : "NO_NEEDS_YOU";
      return { passed: false, code, note: lastWords(shown.text) };
    }
    const waiting = waitingCount(shown.text) ?? 0;
    if (waiting < fewestWaiting) {
      // Home draws no See all for three or fewer: this fires only on a count below the seed's four.
      const note = `See all ${waiting} in Inbox: fewer than ${fewestWaiting} wait.`;
      return { passed: false, code: "FEW_WAITING", note };
    }
    const rows = await context.driver.count(needsYouRows);
    if (rows !== shownRows) {
      const note = `Needs you shows ${rows} rows with ${waiting} waiting, not ${shownRows}.`;
      return { passed: false, code: "NEEDS_YOU_ROWS", note };
    }
    const whyNot = await clickXPathOrWhyNot(context, seeAll, 10_000);
    if (whyNot !== undefined) return { passed: false, code: "NO_SEE_ALL", note: whyNot };
    const opened = await foundWithin(context, inboxList, 30_000);
    if (!opened || (await context.driver.count(seeAll)) > 0) {
      const text = await context.driver.pageText().catch(() => "");
      return { passed: false, code: "SEE_ALL_NO_INBOX", note: lastWords(text) };
    }
    return { passed: true };
  },
};
