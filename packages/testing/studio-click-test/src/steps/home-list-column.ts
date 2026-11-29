import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin } from "../screen.ts";
import { screenText } from "../words.ts";
import { sidebarTab } from "./files-kit.ts";
import { sidebarSwitch } from "./files-tree-parts.ts";
import { onWorkspaceWithoutSettings, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** The active tab's page: the window keeps earlier tabs' pages mounted but hidden. */
const activePage = "//div[@data-tab-page and not(@hidden)]";

/**
 * Home's list in the window's list column (`PlaceListColumn`), the active page, and a list column
 * of the page's own, which Home drew beside the window's before HAL-21059.
 */
export const homeListParts = {
  column: "//*[@data-place-list='home']",
  // The column and its scroll area are the shell's boxes, there before Home's lazy view draws
  // anything in them.
  list: "//*[@data-place-list='home']/*[@data-place-list-scroll]/*",
  page: activePage,
  ownColumn: `${activePage}//*[@data-sidebar-frame]`,
} as const;

/** How long Home's view, a lazy one, may take to draw its list on its first show. */
const listWaitMs = 30_000;

/** The icon rail's width, which the list column starts after. */
const railWidthPx = 64;

/** How far a drawn edge may be off: the browser rounds to whole pixels. */
const tolerancePx = 1;

/**
 * The step for `shell.home-view` (HAL-21059): in a wide window, Home shows its list once, in the
 * window's list column between the rail and the page, and the page draws no list column of its
 * own. Studio's 800 × 600 window shows one pane at a time, so it runs in {@link inWideWindow}.
 */
export const homeListColumn: Step = {
  id: "home-list-column",
  title: "In a wide window, Home's list is the one list column, between the rail and the page",
  requirements: ["shell.home-view"],
  run: (context) => inWideWindow(context, () => opensHomeColumn(context)),
};

async function opensHomeColumn(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await openPlace(context, screenText.home.text))) {
    return { passed: false, code: "NO_HOME", note: "Home didn't open from the rail or Places." };
  }
  // The list takes the places' room on the switch's Studio side; a Files view left picked by an
  // earlier step would show the file tree there. No switch, or Studio picked already, is fine.
  await clickXPathWhenShown(context, sidebarTab(sidebarSwitch.studio.text), 2_000);
  return oneHomeListColumn(context);
}

/**
 * Passes when the window's list column holds Home's list once, the active page has no list column
 * of its own, and the column sits after the rail and ends no later than where the page starts, to
 * a pixel (the framed panel's margin lies between them). No list drawn in the column within 30
 * seconds fails as `NO_HOME_LIST`; a second list column as `HOME_LIST_COLUMNS`; a
 * column over the rail or the page as `HOME_LIST_PLACE`, naming the edges.
 */
export async function oneHomeListColumn(context: StepContext): Promise<StepOutcome> {
  // The column's box shows at once; the step waits for what Home's lazy view draws in it.
  if (!(await foundWithin(context, homeListParts.list, listWaitMs))) {
    const note = "Home shows no list in the window's list column.";
    return { passed: false, code: "NO_HOME_LIST", note };
  }
  const columns = await context.driver.count(homeListParts.column);
  const own = await context.driver.count(homeListParts.ownColumn);
  if (columns !== 1 || own !== 0) {
    const note = `Home shows ${columns} list column(s) in the window and ${own} in its page, not 1 and 0.`;
    return { passed: false, code: "HOME_LIST_COLUMNS", note };
  }
  const column = await context.driver.rect(homeListParts.column);
  const page = await context.driver.rect(homeListParts.page);
  const end = column.x + column.width;
  const afterRail = column.x >= railWidthPx - tolerancePx;
  const beforePage = column.width > 0 && end <= page.x + tolerancePx;
  if (afterRail && beforePage) return { passed: true };
  return {
    passed: false,
    code: "HOME_LIST_PLACE",
    note: `The list column runs from ${column.x}px to ${end}px; the rail ends at ${railWidthPx}px and the page starts at ${page.x}px.`,
  };
}
