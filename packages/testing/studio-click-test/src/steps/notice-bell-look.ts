import type { StepContext, StepOutcome } from "../runner.ts";
import { xpathString } from "../screen.ts";

/**
 * The bell's first stroke, `KindIcon`'s `notice` glyph. `notice-bell-look.test.ts` checks it is
 * still in `packages/studio/kit/src/icons/kind-icon.tsx`.
 */
export const bellStroke = "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z";

/** The tile's side, the kit's `sidebar` avatar (HAL-20675). */
const tilePx = "48px";

/** Where a Notices row and its parts are, as XPaths. */
export interface NoticeRowParts {
  /** The innermost list item that holds the notice's title. */
  readonly row: string;
  /** The row's first child, the tile its mark sits on. */
  readonly tile: string;
  /** The bell's stroke on the tile. */
  readonly bell: string;
  /** A badge anywhere in the row; the bell has none. */
  readonly badge: string;
}

/** The parts of the Notices row whose title holds `title`, such as "Weekly report failed". */
export function noticeRowParts(title: string): NoticeRowParts {
  const row = `(//li[contains(normalize-space(), ${xpathString(title)}) and not(.//li)])[1]`;
  const tile = `${row}/*[1]`;
  return {
    row,
    tile,
    bell: `${tile}//*[local-name()='path' and @d=${xpathString(bellStroke)}]`,
    badge: `${row}//*[@data-avatar-badge]`,
  };
}

/** Whether a computed background colour paints nothing. */
function isClear(colour: string): boolean {
  return colour === "" || colour === "transparent" || colour === "rgba(0, 0, 0, 0)";
}

/** Why the tile isn't the 48px round, filled tile, or undefined when it is. */
async function tileFault(context: StepContext, tile: string): Promise<string | undefined> {
  const height = await context.driver.cssValue(tile, "height");
  const radius = await context.driver.cssValue(tile, "border-top-left-radius");
  if (height !== tilePx || Number.parseFloat(radius) < Number.parseFloat(tilePx) / 2) {
    return `its tile is ${height || "no"} high with ${radius || "no"} corners, not ${tilePx} and round`;
  }
  const fill = await context.driver.cssValue(tile, "background-color");
  return isClear(fill) ? "its tile has no fill" : undefined;
}

/**
 * Reads a Notices row's mark (`inbox.notice-bell`, HAL-20794) from what draws it: the row starts
 * with a 48px round tile with a fill, the kit's bell on it, and no badge anywhere in the row. A
 * missing row fails as `NO_NOTICE`, a badge as `NOTICE_BADGE`, a tile of another size or with no
 * fill as `NOTICE_TILE`, and a tile without the bell as `NO_NOTICE_BELL`. The badge is read first:
 * a badged Avatar wraps its tile in a holder with no corners or fill (`avatar.tsx`), which would
 * otherwise fail as the tile.
 */
export async function noticeBellLook(
  context: StepContext,
  where: string,
  parts: NoticeRowParts,
): Promise<StepOutcome> {
  if ((await context.driver.count(parts.row)) === 0) {
    return { passed: false, code: "NO_NOTICE", note: `${where}: no row at ${parts.row}.` };
  }
  if ((await context.driver.count(parts.badge)) > 0) {
    return { passed: false, code: "NOTICE_BADGE", note: `${where}: its mark has a badge.` };
  }
  const fault = await tileFault(context, parts.tile);
  if (fault !== undefined) {
    return { passed: false, code: "NOTICE_TILE", note: `${where}: ${fault}.` };
  }
  if ((await context.driver.count(parts.bell)) === 0) {
    return { passed: false, code: "NO_NOTICE_BELL", note: `${where}: its tile shows no bell.` };
  }
  return { passed: true };
}
