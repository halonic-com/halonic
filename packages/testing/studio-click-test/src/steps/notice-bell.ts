import { runsPlaceText } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickRow, clickWhenShown, lastWords, waitForText } from "../screen.ts";
import { screenText } from "../words.ts";
import { closesToWelcome } from "./close-workspace.ts";
import { noticeBellLook, noticeRowParts } from "./notice-bell-look.ts";
import { onWorkspaceWithoutSettings, openDemo, openPlace } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** The demo's test model's script, by its path in the demo. */
export const mockScriptFile = "providers/mock.yaml";

/** How long the failed run may take to reach the Inbox's Notices. */
const noticeWaitMs = 90_000;

/** How long Run now may take to say the run started. */
const startedToastWaitMs = 30_000;

/**
 * How long Runs may take to list Weekly report's run: its page loads the first time it shows, and
 * the runner restarts the app after a failing step.
 */
const runsRowWaitMs = 15_000;

/**
 * The words the step reads and the script line it seeds. `notice-bell.test.ts` checks each is
 * still in its file.
 */
export const noticeText = {
  routines: { text: "Routines", file: "packages/studio/shell/src/points/frame.ts" },
  weeklyReport: {
    text: "Weekly report",
    file: "examples/acme/hubs/reports/workflows/routines/weekly-report.routine.yaml",
  },
  runNow: { text: "Run now", file: "packages/studio/features/routines/src/page/page-words.ts" },
  // The start of Run now's toast, "Run started · Weekly report · Run 7addda".
  runStarted: {
    text: "Run started · ",
    file: "packages/studio/features/routines/src/page/page-words.ts",
  },
  failedAt: {
    text: " failed at ",
    file: "packages/studio/features/inbox/src/notices/failed-run-notices.ts",
  },
  // The Reporter's replies in the script, which the step puts a failing reply before.
  reporterScript: { text: "    reporter:", file: "examples/acme/providers/mock.yaml" },
} as const;

/** The Reporter's line in the script, with the line end the copy has (CRLF on a Windows checkout). */
const reporterLine = /^( {4}reporter:)(\r?\n)/m;

/**
 * The reply the seeded script gives the Reporter first. The engine makes a run's mock model at its
 * first model call, from the script as it is then, and a script reply that isn't text stops that
 * (`readScript` in `packages/adapters/model-mock/src/mock-factory.ts`); a mock that took `refuse`
 * replies would fail the call as refused. Either way the call fails, so the run fails.
 */
const refusal = "      - refuse: The click test fails this run on purpose.";

/** The script with the failing reply first in the Reporter's replies, or undefined when it has none. */
export function seededScript(script: string): string | undefined {
  if (!reporterLine.test(script)) return undefined;
  return script.replace(reporterLine, (_line, reporter: string, end: string) =>
    [reporter, end, refusal, end].join(""),
  );
}

/** The words that start Weekly report's failed-run notice: "Weekly report failed at 14:02". */
export const noticeTitle = `${noticeText.weeklyReport.text}${noticeText.failedAt.text.trimEnd()}`;

/** The words that start Run now's toast for Weekly report: "Run started · Weekly report". */
export const startedTitle = `${noticeText.runStarted.text}${noticeText.weeklyReport.text}`;

/**
 * Opens the Routines list from the Places list. No rail button is named Routines: Library's rail
 * entry holds it, and Places leaves out the places another entry holds (`shell.rail-frame`), so
 * Library opens first, as for Agents (run 46192747538).
 */
export async function openRoutines(context: StepContext): Promise<boolean> {
  await openLibrary(context);
  return openPlace(context, noticeText.routines.text);
}

/**
 * Closes the demo and opens it again, so it reads the seeded script, then presses Weekly report's
 * Run now, whose run the seeded reply fails. Run now's toast must say the run started, so a run
 * that never started fails here, apart from one that started but left no notice (HAL-21398).
 */
async function runFailingRoutine(context: StepContext): Promise<StepOutcome> {
  const closed = await inWideWindow(context, () => closesToWelcome(context));
  if (!closed.passed) return closed;
  const opened = await openDemo(context);
  if (!opened.passed) return opened;
  if (!(await openRoutines(context))) {
    return { passed: false, code: "NO_ROUTINES", note: "No Routines." };
  }
  if (!(await clickRow(context, noticeText.weeklyReport.text, 30_000))) {
    return { passed: false, code: "NO_ROUTINE", note: `No ${noticeText.weeklyReport.text} row.` };
  }
  if (!(await clickWhenShown(context, noticeText.runNow.text, 30_000))) {
    return { passed: false, code: "NO_RUN_NOW", note: `No ${noticeText.runNow.text}.` };
  }
  const started = await waitForText(context, startedToastWaitMs, (text) =>
    text.includes(startedTitle) ? true : undefined,
  );
  if (started.value !== true) {
    return { passed: false, code: "RUN_NOT_STARTED", note: lastWords(started.text) };
  }
  return { passed: true };
}

/**
 * What the Runs place says of Weekly report's run, for a missing notice: whether the run failed,
 * is still going or ended well tells a step bug from an Inbox one (HAL-21398).
 */
async function runsLine(context: StepContext): Promise<string> {
  if (!(await openPlace(context, runsPlaceText.text))) return "No Runs in Places.";
  const row = await waitForText(context, runsRowWaitMs, (text) => {
    const flat = text.replaceAll(/\s+/g, " ");
    const at = flat.indexOf(noticeText.weeklyReport.text);
    return at === -1 ? undefined : flat.slice(at, at + 120).trim();
  });
  return row.value ?? `No ${noticeText.weeklyReport.text} run. ${lastWords(row.text)}`;
}

/** Opens the Inbox and reads the failed run's Notices row once it shows. */
async function readNotice(context: StepContext): Promise<StepOutcome> {
  if (!(await openPlace(context, screenText.inbox.text))) {
    return { passed: false, code: "NO_INBOX", note: "No Inbox in Places." };
  }
  const listed = await waitForText(context, noticeWaitMs, (text) =>
    text.includes(noticeTitle) ? true : undefined,
  );
  if (listed.value !== true) {
    const note = `${lastWords(listed.text)} Runs: ${await runsLine(context)}`;
    // Back to the Inbox, so the step's screenshot shows the Inbox that lists no notice.
    await openPlace(context, screenText.inbox.text);
    return { passed: false, code: "NO_NOTICE", note };
  }
  return noticeBellLook(context, "The failed run's notice", noticeRowParts(noticeTitle));
}

/**
 * A routine's failed run leads its Notices row with the bell (HAL-20794). It runs just before
 * Changes turns the demo's history on: with history on and no version, Run now asks to make
 * Weekly report live, and that version would hold only the routine's file (HAL-21233). No click
 * makes a run fail, so the step puts a reply that fails the model call first in the Reporter's replies in
 * the demo's test model script, opens the demo again so it reads it, and presses Weekly report's
 * Run now (Routines reached through Library on the rail). The Inbox then lists "Weekly report
 * failed at …" in Notices, whose tile it reads with `noticeBellLook`. The script goes back as it
 * was, whatever happened.
 */
export const noticeBell: Step = {
  id: "notice-bell",
  title: "A routine's failed run shows in Notices with the bell",
  requirements: ["inbox.notice-bell", "inbox.failed-run-notices"],
  needs: ["engine-answers"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    const script = await context.demoFiles.read(mockScriptFile);
    const seeded = seededScript(script);
    if (seeded === undefined) {
      const note = `The demo's ${mockScriptFile} has no Reporter replies.`;
      return { passed: false, code: "NO_REPORTER_SCRIPT", note };
    }
    await context.demoFiles.write(mockScriptFile, seeded);
    try {
      const started = await runFailingRoutine(context);
      if (!started.passed) return started;
      return await readNotice(context);
    } finally {
      await context.demoFiles.write(mockScriptFile, script);
    }
  },
};
