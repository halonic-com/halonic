import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, lastWords, placeNamed, waitForText } from "../screen.ts";
import { codePageFile, codeWords, codePageParts as parts } from "./code-page-parts.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long the rail may take to show Code, and Code's page its title. */
const showWaitMs = 10_000;

/** How long the tree may take to list the demo's files. */
const treeWaitMs = 30_000;

/** One part of Code's page the step waits for, and how it fails without it. */
interface Part {
  readonly xpath: string;
  readonly waitMs: number;
  readonly code: string;
  readonly note: string;
}

/** What Code's page shows once it opens, in the order the step reads it. */
const opened: readonly Part[] = [
  {
    xpath: parts.list,
    waitMs: showWaitMs,
    code: "NO_CODE_PAGE",
    note: `The rail's Code opened no list column titled "${codeWords.title.text}".`,
  },
  {
    xpath: parts.rows,
    waitMs: treeWaitMs,
    code: "NO_CODE_TREE",
    note: "Code's list column shows no file tree.",
  },
  {
    xpath: parts.chips,
    waitMs: 0,
    code: "NO_CODE_CHIPS",
    note: `Code's list column has no "${codeWords.chipsLabel.text}" chips with ${codeWords.allChip.text} and ${codeWords.problemsChip.text}.`,
  },
  {
    xpath: parts.noFile,
    waitMs: 0,
    code: "NO_EMPTY_PANE",
    note: `Beside the list, the content pane doesn't read "${codeWords.noFileTitle.text}" over "${codeWords.noFileDescription.text}".`,
  },
];

/**
 * Step 62 (HAL-21076): Code's page from the rail. In a 1280 × 800 window, the size of
 * `files.code-page`'s example, it clicks Code on the rail and reads the page: the "Code" title over
 * the tree in the window's list column, the All and Problems chips, and "No file open" in the pane,
 * and that it shows that one file tree, so one list column (`shell.rail-frame`). Then it
 * searches for Writer's file, opens it from its row, and reads the file's head in the pane: its
 * name as the heading, its folder under it. The places step opens pages from the
 * Places list; Code is only on the rail, so this step clicks it there. A click on the selected
 * entry leaves the tab as it is, and Code's entry holds file tabs as well as its page, so the step
 * opens Library first: Code's click then opens Code's page whichever page the steps before leave
 * in the tab (HAL-21448).
 */
export const codePage: Step = {
  id: "code-page",
  title: 'Code opens from the rail with the tree in the list column and "No file open"',
  requirements: [
    "files.rail-entry",
    "files.code-page",
    "files.code-list-chips",
    "files.code-pane-header",
    "studio.folder-facts",
  ],
  run: (context) => inWideWindow(context, () => opensCode(context)),
};

async function opensCode(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  await openLibrary(context);
  const rail = placeNamed(codeWords.railEntry.text);
  if (!(await clickXPathWhenShown(context, rail, showWaitMs))) {
    // The rail shows Code only for a folder with code in it (`files.rail-entry`).
    const note = `Code isn't on the rail. ${await screenNote(context)}`;
    return { passed: false, code: "NO_CODE_IN_RAIL", note };
  }
  for (const part of opened) {
    if (!(await foundWithin(context, part.xpath, part.waitMs))) {
      return { passed: false, code: part.code, note: part.note };
    }
  }
  // The window's list column draws Code's tree, so neither the page nor the sidebar draws another.
  const trees = await context.driver.count(parts.trees);
  if (trees !== 1) {
    const note = `Code's page shows ${trees} file trees, where the window's list column holds the one.`;
    return { passed: false, code: "NOT_ONE_LIST_COLUMN", note };
  }
  return opensFile(context);
}

/**
 * Searches the list column for the demo's Writer file, whose row the search shows under open
 * folders, clicks it, and reads its head in the content pane.
 */
async function opensFile(context: StepContext): Promise<StepOutcome> {
  const { name, folder, search } = codePageFile;
  await context.driver.type(parts.search, search);
  if (!(await clickXPathWhenShown(context, parts.fileRow, showWaitMs))) {
    const note = `"${search}" in Code's search shows no row for ${codePageFile.path}.`;
    return { passed: false, code: "NO_FILE_ROW", note };
  }
  if (await foundWithin(context, parts.header, showWaitMs)) return { passed: true };
  const named = (await context.driver.count(parts.headerWithoutFolder)) > 0;
  const note = named
    ? `The pane's head names ${name} but doesn't show "${folder}" under it.`
    : `The pane shows no head with ${name} as its heading.`;
  return { passed: false, code: "NO_PANE_HEADER", note };
}

async function screenNote(context: StepContext): Promise<string> {
  const { text } = await waitForText(context, 0, () => undefined);
  return lastWords(text);
}
