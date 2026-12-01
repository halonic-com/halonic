import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickWhenShown, foundWithin } from "../screen.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { codeWords } from "./code-page-parts.ts";
import { openWorkspaceMenu } from "./demo-workspace.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The made-up code folder the step opens, in Documents: Acme's billing service. */
export const acmeCodeFolder = "Acme billing code";

/** Its files: code and a README, no `workspace.yaml` and no `.halonic/`, so no items. */
export const acmeCodeFiles: Readonly<Record<string, string>> = {
  "README.md": "# Acme billing\n\nAcme's made-up billing service.\n",
  "src/main.ts":
    "export const invoiceTotal = (lines: number[]) => lines.reduce((a, b) => a + b, 0);\n",
};

/** How long the picker, and then the rail of the folder it opened, may take to show. */
const showWaitMs = 30_000;

const codeOnRail = railEntryNamed(codeWords.railEntry.text);
const libraryOnRail = railEntryNamed(screenText.library.text);

/**
 * The step for opening a code folder (HAL-22571; HAL-20673 rail flows, section 0): the workspace
 * menu's Open a folder… opens the shell's folder picker, where the click test picks a made-up
 * folder of Acme's code without `workspace.yaml`. Studio opens it as a code folder without items,
 * so the rail shows Code and no Library. It runs last but for the code folder offer step, which
 * needs the folder it leaves open.
 */
export const codeFolderOpen: Step = {
  id: "code-folder-open",
  title: "A folder without workspace.yaml opens as a code folder, with Code on the rail",
  requirements: ["studio.folder-facts", "studio.desktop-rail-entries"],
  run: (context) => inWideWindow(context, () => opensCodeFolder(context)),
};

async function opensCodeFolder(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  const menu = await openWorkspaceMenu(context);
  if (!menu.passed) return menu;
  if (!(await clickWhenShown(context, basicsText.openFolderRow.text, 10_000))) {
    const note = `The workspace menu has no ${basicsText.openFolderRow.text} row.`;
    return { passed: false, code: "NO_OPEN_FOLDER_ROW", note };
  }
  const refused = await context.pickNewFolder(acmeCodeFolder, acmeCodeFiles, showWaitMs);
  if (refused !== undefined) return { passed: false, code: "FOLDER_NOT_PICKED", note: refused };
  // The trust check shows only for a folder with runnable files; no dialog is fine.
  await clickWhenShown(context, buttonLabels.trust.text, 5_000);
  if (!(await foundWithin(context, codeOnRail, showWaitMs))) {
    const note = `With ${acmeCodeFolder} open, the rail shows no Code.`;
    return { passed: false, code: "NO_CODE_IN_RAIL", note };
  }
  if ((await context.driver.count(libraryOnRail)) === 0) return { passed: true };
  const note = `${acmeCodeFolder} has no items, but the rail shows Library: it opened as a workspace project.`;
  return { passed: false, code: "LIBRARY_IN_RAIL", note };
}
