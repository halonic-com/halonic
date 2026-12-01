import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed, pollEveryMs } from "../screen.ts";
import { screenText } from "../words.ts";
import { codeWords } from "./code-page-parts.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { railNav } from "./rail-current.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * The one file in the demo's one code folder, `examples/`: while it is there, the demo's rail
 * shows Code (`studio.folder-facts`). `rail-front.test.ts` checks the Acme example still holds it
 * and no other.
 */
export const demoCodeFile = "examples/refund-question.json";

/** How long the rail may take to follow the folder after the window came to the front. */
const followWaitMs = 20_000;

/** Code's button on the rail, and the same button inside an entry marked as one that appeared. */
const codeOnRail = railEntryNamed(codeWords.railEntry.text);
export const codeAppeared = `${railNav}//li[@data-rail-appeared]//*[@aria-label='${codeWords.railEntry.text}']`;

/** What the announcer says when Code comes back (`shell.rail-entry-announce`). */
export const codeArrivalWords = `${codeWords.railEntry.text} is now in the sidebar.`;
/** The window's polite live region (`frame-regions.tsx`) while it says {@link codeArrivalWords}. */
export const codeAnnounced = `//div[@aria-live='polite'][normalize-space()='${codeArrivalWords}']`;

// Runs in the page, which holds the shell's IPC, as the review seed does. The demo is the first
// of `Acme demo`, `Acme demo 2`, … in Documents that is open in this window: the shell refuses a
// folder that isn't. "hide" reads the file, removes it and answers `{ kept: its text }`; "restore"
// writes `kept` back. Both go past Studio's own saving, as another program's change does, and
// then send the window the focus event it gets when it comes to the front: WebDriver can't put
// another program's window in front of Studio's and Studio's back again.
const pageScript = (action: "hide" | "restore"): string => `
  const [path, kept, done] = arguments;
  const invoke = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args);
  const act = async () => {
    const documents = String(await invoke("documents_folder")).replace(/[\\\\/]+$/, "");
    let refused = "";
    for (let number = 1; number <= 9; number += 1) {
      const workspace = documents + "\\\\" + (number === 1 ? "Acme demo" : "Acme demo " + number);
      try {
        if (${JSON.stringify(action)} === "restore") {
          await invoke("fs_write", { workspace, path, text: kept });
          window.dispatchEvent(new Event("focus"));
          return "restored";
        }
        const text = await invoke("fs_read", { workspace, path });
        if (typeof text !== "string") return "NO_FILE";
        await invoke("fs_remove", { workspace, path });
        window.dispatchEvent(new Event("focus"));
        return { kept: text };
      } catch (error) {
        refused = JSON.stringify(error);
      }
    }
    return "NO_DEMO_FOLDER " + refused;
  };
  act().then(done, (error) => done("FAILED " + JSON.stringify(error)));
`;

/**
 * The step for the window coming to the front (HAL-21422; HAL-20673 rail flows, lines 7 and 9):
 * with the tab on Library, a page script removes the demo's one code file past Studio's own
 * saving and sends the window its focus event, and the rail drops Code; the script writes the file
 * back and sends the event again, and Code is on the rail again, in an entry marked as one that
 * appeared, which is the one that fades in, and the polite live region says "Code is now in the
 * sidebar." (`shell.rail-entry-announce`). The file goes back whatever the step finds. It runs
 * right before Code's page step, which reads the rail after the file is back.
 */
export const railFront: Step = {
  id: "rail-front",
  title: "The rail follows a change made outside Studio once the window comes to the front",
  requirements: ["studio.folder-facts", "shell.rail-entry-appears", "shell.rail-entry-announce"],
  run: (context) => inWideWindow(context, () => followsFolder(context)),
};

async function followsFolder(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // A tab on Code or on a file keeps Code's entry (`shell.rail-entries`), so the tab leaves first.
  if (!(await clickXPathWhenShown(context, placeNamed(screenText.library.text), followWaitMs))) {
    return { passed: false, code: "NO_LIBRARY_IN_RAIL", note: "The rail shows no Library." };
  }
  if (!(await foundWithin(context, codeOnRail, followWaitMs))) {
    const note = `The demo's rail shows no Code, though ${demoCodeFile} is a file in a code folder.`;
    return { passed: false, code: "NO_CODE_IN_RAIL", note };
  }
  const hidden = await context.driver.runAsync(pageScript("hide"), [demoCodeFile, ""]);
  if (!isKept(hidden)) {
    const note = `The page script couldn't remove ${demoCodeFile} (${String(hidden)}).`;
    return { passed: false, code: "FILE_NOT_REMOVED", note };
  }
  const restore = () => context.driver.runAsync(pageScript("restore"), [demoCodeFile, hidden.kept]);
  const gone = await goneWithin(context, codeOnRail, followWaitMs).catch(async (error: unknown) => {
    // The file goes back before the step's own error is passed on.
    await restore();
    throw error;
  });
  const restored = await restore();
  if (restored !== "restored") {
    const note = `The page script couldn't write ${demoCodeFile} back (${String(restored)}).`;
    return { passed: false, code: "FILE_NOT_RESTORED", note };
  }
  if (!gone) {
    const note = `With ${demoCodeFile} removed and the window in front again, the rail still shows Code.`;
    return { passed: false, code: "CODE_STAYED", note };
  }
  if (!(await foundWithin(context, codeOnRail, followWaitMs))) {
    const note = `With ${demoCodeFile} back and the window in front again, the rail shows no Code.`;
    return { passed: false, code: "CODE_NOT_BACK", note };
  }
  if ((await context.driver.count(codeAppeared)) === 0) {
    const note = "Code is back on the rail, in an entry that isn't marked as one that appeared.";
    return { passed: false, code: "NO_FADE_MARK", note };
  }
  if (await foundWithin(context, codeAnnounced, followWaitMs)) return { passed: true };
  const note = `Code is back on the rail, but the polite live region doesn't say "${codeArrivalWords}".`;
  return { passed: false, code: "NOT_ANNOUNCED", note };
}

/** What the hide script answers once the file is removed: its text, to write back. */
function isKept(answer: unknown): answer is { readonly kept: string } {
  if (typeof answer !== "object" || answer === null) return false;
  return "kept" in answer && typeof answer.kept === "string";
}

/** Whether `xpath` finds nothing within `waitMs`. */
async function goneWithin(context: StepContext, xpath: string, waitMs: number): Promise<boolean> {
  for (let waited = 0; waited <= waitMs; waited += pollEveryMs) {
    if ((await context.driver.count(xpath)) === 0) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}
