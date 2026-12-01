import { acmeNotesTool } from "../acme-notes-mcp.ts";
import type { TextInFile } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import {
  clickRow,
  clickWhenShown,
  clickXPathWhenShown,
  foundWithin,
  lastWords,
  pollEveryMs,
  waitForText,
  xpathString,
} from "../screen.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels, screenText } from "../words.ts";
import { acmeNotesName, removeAcmeNotes, seedAcmeNotes } from "./acme-notes-seed.ts";
import { closesToWelcome } from "./close-workspace.ts";
import { noticeText, openRoutines, startedTitle } from "./notice-bell.ts";
import { onWorkspace, onWorkspaceWithoutSettings, openDemo, openPlace } from "./open-demo.ts";
import { runsFilterParts } from "./runs-filters.ts";
import { runsColumnParts } from "./runs-list-column.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

const libraryWords = "packages/studio/features/library/src/library-words.ts";
const statusWords = "packages/studio/features/library/src/status-words.ts";
const reviewWords = "packages/studio/features/library/src/listed-tools-words.ts";
const copyDetailsWords = "packages/studio/shell/src/errors/copy-details-words.ts";

/**
 * The Library's words the steps read. `library-host-waiting.test.ts` checks each is still in its
 * file.
 */
export const hostWaitingText = {
  // The tab's plural; its label starts with a capital, "Connectors".
  connectors: { text: "connectors", file: libraryWords },
  waitingHeading: { text: "Off until you review them", file: statusWords },
  // The end of `"read_note" stays off until you review it.`
  waitingLineEnd: { text: " stays off until you review it.", file: statusWords },
  reviewTools: { text: "Review tools", file: reviewWords },
  // The start of "Approve all (1)".
  approveAll: { text: "Approve all (", file: reviewWords },
  // Shown only once the Status section has loaded and lists nothing, so a blank read can't pass.
  nothingRefused: { text: "Nothing refused since Halonic started.", file: statusWords },
  // The start of "Couldn't list the tools: the engine isn't answering. …", which Try again follows.
  toolsNotListed: { text: "Couldn't list the tools: ", file: reviewWords },
  tryAgain: { text: "Try again", file: reviewWords },
  copyDetails: { text: "Copy details", file: copyDetailsWords },
} as const satisfies Record<string, TextInFile>;

const connectorsTab = `${hostWaitingText.connectors.text.charAt(0).toUpperCase()}${hostWaitingText.connectors.text.slice(1)}`;

/**
 * The Library's Connectors chip: a kit filter chip is a radio inside a label, not a button, so a
 * click by name finds nothing (run 46510618590). Its label may end in a count, "Connectors 1".
 */
const connectorsChip = `//*[@role='radiogroup']//label[starts-with(normalize-space(), ${xpathString(connectorsTab)})]//input[@type='radio']`;

/** The Status section's line for the fixture's tool: `"read_note" stays off until you review it.` */
export const waitingLine = `"${acmeNotesTool.name}"${hostWaitingText.waitingLineEnd.text}`;

/** The review's button that approves the one tool waiting. */
export const approveOne = `${hostWaitingText.approveAll.text}1)`;

/** How much longer Run now may take when it asks to trust the connector's program first. */
const trustWaitMs = 20_000;
/** How long Run now may take to say the run started. */
const startedWaitMs = 30_000;
/** How long the run may take to reach the Reporter, which lists the connector's tools. */
const runWaitMs = 90_000;
/** How long the Library's list and the connector's page may take to load. */
const pageWaitMs = 30_000;
/** How long the agent host may take to answer which tools wait, after the page opened. */
const hostWaitMs = 30_000;

/**
 * The first half of the click step for `studio.library-host-waiting` (HAL-22236): the demo gets
 * the Acme notes connector, a stdio MCP program the click test ships with one tool nobody
 * approved, and the Reporter gets the connector. The demo opens again, so it reads both files, and
 * Weekly report's Run now starts a run that lists the connector's tools once its trust check (the
 * connector is a program to start) is answered.
 * It passes once the connector's Status section in the Library lists the tool under "Off until
 * you review them". The files stay for the next step, unless this one fails.
 */
export const libraryWaitingRun: Step = {
  id: "library-waiting-run",
  title: "A run leaves a connector's tool waiting in the Library",
  requirements: ["studio.library-host-waiting"],
  // The agent host, which starts the connector and keeps its waiting tools, runs in WSL.
  needs: ["engine-answers", "sandbox-wsl-setup"],
  // The agent host the setup started in the open app timed out every Library request until the
  // app restarted (run 46597118190): start on the host a fresh app starts, as after a reboot.
  restartsFirst: true,
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    const refused = await seedAcmeNotes(context.demoFiles);
    if (refused !== undefined) return { passed: false, code: "REPORTER_NOT_SEEDED", note: refused };
    let outcome: StepOutcome | undefined;
    try {
      outcome = await inWideWindow(context, () => runLeavesToolWaiting(context));
      return outcome;
    } finally {
      // The next step reads the connector after its restart; it never runs after a failure here.
      if (outcome?.passed !== true) await removeAcmeNotes(context.demoFiles);
    }
  },
};

/**
 * The second half (HAL-22236): on an app that quit fully and started again, this window's chats
 * and runs left nothing waiting, so only the agent host can list the tool. The connector's Status
 * section must still list it; Review tools' Approve all (1) approves it, and the line must leave
 * with no other click, key or window switch after it. The demo gets its files back, pass or fail.
 */
export const libraryWaitingAfterRestart: Step = {
  id: "library-waiting-after-restart",
  title: "After a restart the Library still lists the waiting tool, and approving it takes it off",
  requirements: ["studio.library-host-waiting"],
  needs: ["library-waiting-run"],
  restartsFirst: true,
  run: async (context) => {
    try {
      // A restarted app is on Welcome.
      const workspace = await onWorkspace(context);
      if (!workspace.passed) return workspace;
      return await inWideWindow(context, () => approveListedTool(context));
    } finally {
      await removeAcmeNotes(context.demoFiles);
    }
  },
};

/** Opens the demo again, runs Weekly report, then reads the tool in the connector's Status. */
async function runLeavesToolWaiting(context: StepContext): Promise<StepOutcome> {
  const closed = await closesToWelcome(context);
  if (!closed.passed) return closed;
  const opened = await openDemo(context);
  if (!opened.passed) return opened;
  if (!(await openRoutines(context))) {
    return { passed: false, code: "NO_ROUTINES", note: "No Routines." };
  }
  const { weeklyReport, runNow } = noticeText;
  if (!(await clickRow(context, weeklyReport.text, pageWaitMs))) {
    return { passed: false, code: "NO_ROUTINE", note: `No ${weeklyReport.text} row.` };
  }
  if (!(await clickWhenShown(context, runNow.text, pageWaitMs))) {
    return { passed: false, code: "NO_RUN_NOW", note: `No ${runNow.text}.` };
  }
  const started = await runStarts(context);
  if (!started.passed) {
    return { passed: false, code: "RUN_NOT_STARTED", note: lastWords(started.text) };
  }
  const page = await openAcmeNotes(context);
  if (!page.passed) return page;
  const listed = await listsWaitingTool(context, runWaitMs, "TOOL_NOT_WAITING");
  if (listed.passed) return listed;
  // "Halonic ran into a problem it can't explain yet." keeps its cause in Copy details (run
  // 46649165157): copy it while the connector's page shows it, and paste it in Runs below.
  const copied = await clickWhenShown(context, hostWaitingText.copyDetails.text, pollEveryMs);
  // The connector's page can't say what became of the run (run 46534687541): add its own page.
  const run = await weeklyReportRunWords(context);
  const details = copied
    ? ` ${hostWaitingText.copyDetails.text}: ${await pastedDetails(context)}`
    : "";
  return { ...listed, note: `${listed.note} ${runRef(started.text)}: ${run}${details}` };
}

/**
 * What Copy details put on the clipboard: the driver can't read the clipboard, so it is pasted
 * over the words in Runs' text filter and read back from there.
 */
async function pastedDetails(context: StepContext): Promise<string> {
  const filter = runsFilterParts.textFilter;
  try {
    await context.driver.click(filter);
    await context.driver.pressKeys([keys.control, "a"]);
    await context.driver.pressKeys([keys.control, "v"]);
    const pasted = (await context.driver.attribute(filter, "value")) ?? "";
    const words = pasted.replaceAll(/\s+/g, " ").trim().slice(0, noteWordsMax);
    return words === "" ? "nothing was pasted." : words;
  } catch (error) {
    return `they couldn't be pasted in Runs (${error instanceof Error ? error.message : String(error)}).`;
  }
}

/** The run's id in Run now's toast, "Run started · Weekly report · Run 7addda", as "Run 7addda". */
function runRef(text: string): string {
  return /Run [0-9a-f]{6,}/.exec(text.slice(text.indexOf(startedTitle)))?.[0] ?? "The run";
}

/** The last words of Weekly report's newest run's page, opened from Runs, for a failure's note. */
async function weeklyReportRunWords(context: StepContext): Promise<string> {
  if (!(await openPlace(context, screenText.runs.text))) return "Runs didn't open.";
  if (!(await foundWithin(context, runsFilterParts.textFilter, pageWaitMs))) {
    return "Runs has no text filter.";
  }
  await context.driver.type(runsFilterParts.textFilter, noticeText.weeklyReport.text);
  if (!(await foundWithin(context, runsColumnParts.firstRow, pageWaitMs))) {
    return `Runs lists no ${noticeText.weeklyReport.text} run.`;
  }
  await context.driver.click(runsColumnParts.firstRow);
  await foundWithin(context, runsColumnParts.runInPane, pageWaitMs);
  return wordsFrom(await context.driver.pageText().catch(() => ""), runStepsHeading);
}

/** Where a run's page lists its steps, which say what each step did. */
const runStepsHeading = "Every step";

/**
 * Waits for "Run started", pressing Trust once if Run now asks to trust the connector's program
 * first. Reopening the demo asks nothing, and a demo already trusted shows no dialog. Both are
 * looked for in one loop: the toast closes after 5–10 s, so waiting for Trust first would miss it.
 */
async function runStarts(context: StepContext): Promise<{ passed: boolean; text: string }> {
  let trusted = false;
  let text = "";
  const reads = Math.ceil((trustWaitMs + startedWaitMs) / pollEveryMs);
  for (let read = 0; read < reads; read += 1) {
    text = await context.driver.pageText().catch(() => "");
    if (text.includes(startedTitle)) return { passed: true, text };
    // A missed click already waited one poll, so only a landed one sleeps here.
    if (!trusted) trusted = await clickWhenShown(context, buttonLabels.trust.text, pollEveryMs);
    if (trusted) await context.sleep(pollEveryMs);
  }
  return { passed: false, text };
}

/** Reads the tool in the connector's Status, approves it in Review tools and waits for it to leave. */
async function approveListedTool(context: StepContext): Promise<StepOutcome> {
  const page = await openAcmeNotes(context);
  if (!page.passed) return page;
  const listed = await listsWaitingTool(context, hostWaitMs, "NOT_LISTED_AFTER_RESTART");
  if (!listed.passed) return listed;
  const { reviewTools } = hostWaitingText;
  if (!(await clickWhenShown(context, reviewTools.text, pageWaitMs))) {
    return { passed: false, code: "NO_REVIEW_TOOLS", note: `No ${reviewTools.text}.` };
  }
  if (!(await clickWhenShown(context, approveOne, pageWaitMs))) {
    return { passed: false, code: "NO_APPROVE_ALL", note: `No ${approveOne} in the review.` };
  }
  // Nothing else happens before the check: the line must leave without a focus change or a reload,
  // and the loaded section must say it lists nothing, so an empty or loading page doesn't pass.
  const { nothingRefused } = hostWaitingText;
  const left = await waitForText(context, hostWaitMs, (text) =>
    text.includes(nothingRefused.text) && !text.includes(waitingLine) ? true : undefined,
  );
  if (left.value === true) return { passed: true };
  const note = `After ${approveOne} the Status section doesn't say "${nothingRefused.text}" without ${waitingLine} ${lastWords(left.text)}`;
  return { passed: false, code: "STILL_LISTED", note };
}

/** Opens Library › Connectors › Acme notes, from the Inbox, so the click on Library opens its page. */
async function openAcmeNotes(context: StepContext): Promise<StepOutcome> {
  // A click on the selected Library leaves the tab as it is, and Library is selected on every
  // page it holds: open the Inbox first.
  await openPlace(context, screenText.inbox.text);
  await openLibrary(context);
  if (!(await clickXPathWhenShown(context, connectorsChip, pageWaitMs))) {
    return {
      passed: false,
      code: "NO_CONNECTORS_TAB",
      note: `No ${connectorsTab} in the Library.`,
    };
  }
  if (!(await clickRow(context, acmeNotesName, pageWaitMs))) {
    return { passed: false, code: "NO_CONNECTOR", note: `No ${acmeNotesName} row in Connectors.` };
  }
  return { passed: true };
}

/** Waits for the connector's Status to list the tool under "Off until you review them". */
async function listsWaitingTool(
  context: StepContext,
  waitMs: number,
  code: string,
): Promise<StepOutcome> {
  const { waitingHeading, toolsNotListed, tryAgain } = hostWaitingText;
  let text = "";
  for (let read = 0; read < Math.ceil(waitMs / pollEveryMs); read += 1) {
    text = await context.driver.pageText().catch(() => "");
    if (text.includes(waitingHeading.text) && text.includes(waitingLine)) return { passed: true };
    // The page lists the tools once and says the engine "may still be starting" (run 46534687541):
    // press Try again, as a person would. A missed click already waited one poll.
    if (!text.includes(toolsNotListed.text)) await context.sleep(pollEveryMs);
    else if (await clickWhenShown(context, tryAgain.text, pollEveryMs))
      await context.sleep(pollEveryMs);
  }
  // The page's last words are the status bar's (run 46545383592): give the connector's page instead.
  const note = `No ${waitingLine} under "${waitingHeading.text}". ${wordsFrom(text, acmeNotesName)}`;
  return { passed: false, code, note };
}

/** How many characters of a page a failure's note gives from where it starts. */
const noteWordsMax = 700;

/**
 * The page's words from the last `start` on, or from its beginning without one, for a failure's
 * note: what a section says, where `lastWords` gives the status bar under it.
 */
export function wordsFrom(text: string, start: string): string {
  const flat = text.replaceAll(/\s+/g, " ").trim();
  const from = Math.max(flat.lastIndexOf(start), 0);
  const words = flat.slice(from, from + noteWordsMax);
  return from + noteWordsMax < flat.length ? `${words}…` : words;
}
