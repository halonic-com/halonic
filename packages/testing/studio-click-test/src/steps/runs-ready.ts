import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { lastWords, waitForText } from "../screen.ts";
import { words } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";

/**
 * How long the step waits for "Getting runs ready…" to go: the shell gives the agent host a minute
 * to start before it reads as failed, and the first WSL start of the day can take about that long.
 */
export const runsReadyWithinMs = 90_000;

/**
 * The demo's workspace while the agent host starts (`shell.runs-ready-item`, HAL-21485): the
 * workspace is open, and the status bar's "Getting runs ready…" goes once the host has started.
 * The step can't hold the host back, so on a fast start it never sees the item; it checks that the
 * item never stays, and says in its note whether it saw it. The shell's own tests check the item
 * while it shows.
 */
export const runsReady: Step = {
  id: "runs-ready",
  title: "The demo's workspace is open, and Getting runs ready… goes once the host has started",
  requirements: ["shell.runs-ready-item"],
  run: async (context) => {
    const workspace = await onWorkspaceWithoutSettings(context);
    if (!workspace.passed) return workspace;
    return itemGoes(context);
  },
};

async function itemGoes(context: StepContext): Promise<StepOutcome> {
  let seen = false;
  const gone = await waitForText(context, runsReadyWithinMs, (text) => {
    // A failed read gives "", which would read as the words gone: only a page with text counts.
    if (text.trim() === "") return undefined;
    if (!text.includes(words.runsGettingReady)) return true;
    seen = true;
    return undefined;
  });
  if (gone.value === true) {
    return seen
      ? { passed: true, note: `"${words.runsGettingReady}" showed, then went.` }
      : { passed: true };
  }
  const waited = `${runsReadyWithinMs / 1000} s`;
  if (gone.text.trim() === "") {
    return { passed: false, code: "NO_PAGE_TEXT", note: `The page read nothing for ${waited}.` };
  }
  const note = `"${words.runsGettingReady}" still shows after ${waited}. Screen: ${lastWords(gone.text)}`;
  return { passed: false, code: "RUNS_NEVER_READY", note };
}
