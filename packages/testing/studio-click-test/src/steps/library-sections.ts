import type { TextInFile } from "../place-words.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, xpathString } from "../screen.ts";
import { screenText } from "../words.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

const placeNames = "packages/studio/shell/src/points/frame.ts";

/**
 * The places' names the step reads. `library-sections.test.ts` checks they are still in their
 * file.
 */
export const librarySectionWords = {
  agents: { text: "Agents", file: placeNames },
  workflows: { text: "Workflows", file: placeNames },
  routines: { text: "Routines", file: placeNames },
} as const satisfies Record<string, TextInFile>;

const sectionNames = Object.values(librarySectionWords).map((word) => word.text);

const named = (text: string) => `contains(normalize-space(), ${xpathString(text)})`;

/**
 * Where the step looks: a row below the Library's list, a marked one, and the sidebar outside it.
 */
export const librarySectionParts = {
  sectionRow: (text: string) =>
    `//*[@data-place-list='library']//*[@data-place-sections]//a[${named(text)}]`,
  currentRow: (text: string) =>
    `//*[@data-place-list='library']//*[@data-place-sections]//a[@aria-current='page' and ${named(text)}]`,
  sidebarRow: (text: string) =>
    `//nav[@aria-label='Places'][not(ancestor::*[@data-place-list])]//a[${named(text)}]`,
} as const;

/** How long the Library's list column may take to load after the Library opens. */
const listWaitMs = 30_000;
/** How long Agents may take to open after the click. */
const openWaitMs = 10_000;

/**
 * The step for `shell.list-column-sections` on the Library (HAL-21415, rail flows line 2a): in a
 * wide window it opens the Inbox, then Library from the rail, finds Agents, Workflows and Routines
 * as rows below the Library's list, clicks Agents, and checks that the list column still shows
 * the Library's list with Agents marked, and that no sidebar list beside it lists any of the three.
 */
export const librarySections: Step = {
  id: "library-sections",
  title: "Agents, Workflows and Routines are sections of the Library's list",
  requirements: ["shell.list-column-sections", "library.rail-entry"],
  run: (context) => inWideWindow(context, () => opensAgents(context)),
};

async function opensAgents(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // A click on the selected Library leaves the tab as it is, and Library is selected on every page
  // it holds, such as Writer's agent page the step before leaves open: open the Inbox first.
  await openPlace(context, screenText.inbox.text);
  await openLibrary(context);
  for (const name of sectionNames) {
    if (!(await foundWithin(context, librarySectionParts.sectionRow(name), listWaitMs))) {
      const note = `The Library's list column shows no "${name}" row.`;
      return { passed: false, code: "NO_LIBRARY_SECTION", note };
    }
  }
  const agents = librarySectionWords.agents.text;
  if (!(await clickXPathWhenShown(context, librarySectionParts.sectionRow(agents), openWaitMs))) {
    const note = `The "${agents}" row in the Library's list couldn't be clicked.`;
    return { passed: false, code: "AGENTS_NOT_OPENED", note };
  }
  if (!(await foundWithin(context, librarySectionParts.currentRow(agents), openWaitMs))) {
    const note = `After the click, the list column no longer shows the Library's list with "${agents}" marked.`;
    return { passed: false, code: "LIBRARY_LIST_LEFT", note };
  }
  for (const name of sectionNames) {
    if ((await context.driver.count(librarySectionParts.sidebarRow(name))) > 0) {
      const note = `The sidebar beside the Library's list still lists "${name}".`;
      return { passed: false, code: "SECTION_IN_SIDEBAR", note };
    }
  }
  return { passed: true };
}
