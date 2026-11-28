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

/**
 * Opens the Routines list from the Places list. No rail button is named Routines: Library's rail
 * entry holds it, and Places leaves out the places another entry holds (`shell.rail-frame`), so
 * Library opens first, as for Agents (run 46192747538).
 */
async function openRoutines(context: StepContext): Promise<boolean> {
  await openLibrary(context);
  return openPlace(context, noticeText.routines.text);
}

/**
 * Closes the demo and opens it again, so it reads the seeded script, then presses Weekly report's
 * Run now, whose run the seeded reply fails.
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
  return { passed: true };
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
    return { passed: false, code: "NO_NOTICE", note: lastWords(listed.text) };
  }
  return noticeBellLook(context, "The failed run's notice", noticeRowParts(noticeTitle));
}

/**
 * Step 39 (HAL-20794): a routine's failed run leads its Notices row with the bell. No click makes
 * a run fail, so the step puts a reply that fails the model call first in the Reporter's replies in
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
