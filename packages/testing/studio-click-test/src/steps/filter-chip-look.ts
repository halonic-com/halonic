import type { StepContext, StepOutcome } from "../runner.ts";
import { foundWithin, xpathString } from "../screen.ts";

/**
 * The name of the Agents list's row of hub chips. `filter-chip-look.test.ts` checks it is still in
 * its file.
 */
export const hubChipsLabel = {
  text: "Hub",
  file: "packages/studio/features/agents/src/list/list-words.ts",
} as const;

/** The Hub row's first chip, named so another one-of row on the page (Library's kinds) isn't read. */
const firstHubChip = `(//*[@role='radiogroup' and @aria-label=${xpathString(hubChipsLabel.text)}]/label)[1]`;

/**
 * The first chip of the Agents list's Hub chips: the label that sizes the chip, and the native
 * radio inside it, which is the pill with its corners.
 */
export const firstFilterChip = {
  chip: firstHubChip,
  pill: `${firstHubChip}/input[@type='radio']`,
} as const;

/**
 * The first chip of the Inbox's project line, the fieldset named "Project" (`inbox.project-line`).
 * The kit's `FilterChip` is one button, so it sizes the chip and is the pill.
 */
export const firstProjectChip = {
  chip: "(//fieldset[@aria-label='Project']/button)[1]",
  pill: "(//fieldset[@aria-label='Project']/button)[1]",
} as const;

/** The new design's chip height, `min-h-control-md` (HAL-20675). */
const chipHeightPx = "32px";

/**
 * Whether a computed corner is a full pill's on a 32px chip: `rounded-full` computes to a huge
 * length, never less than half the height.
 */
function isFullRadius(radius: string): boolean {
  return Number.parseFloat(radius) >= Number.parseFloat(chipHeightPx) / 2;
}

/** Where a chip is, as XPaths: the label that sizes it and the pill that has its corners. */
export interface ChipParts {
  readonly chip: string;
  readonly pill: string;
}

/**
 * Reads the first chip of a row (`kit.filter-chips`, HAL-20794) from the computed values that make
 * it, so a chip whose words stretch it still shows a broken size: its least height is 32px and
 * its pill's corners are full. It waits up to `waitMs` for the row to show. No row fails as
 * `NO_FILTER_CHIPS`, and any other least height or corner as `FILTER_CHIP_LOOK`, naming what it read.
 */
async function readChipLook(
  context: StepContext,
  where: string,
  parts: ChipParts,
  waitMs: number,
): Promise<StepOutcome> {
  if (!(await foundWithin(context, parts.pill, waitMs))) {
    return { passed: false, code: "NO_FILTER_CHIPS", note: `${where} shows no filter chips.` };
  }
  const height = await context.driver.cssValue(parts.chip, "min-height");
  const radius = await context.driver.cssValue(parts.pill, "border-top-left-radius");
  if (height === chipHeightPx && isFullRadius(radius)) return { passed: true };
  const read = `${height || "no"} least height and ${radius || "no"} corners`;
  const note = `${where}: its first chip has ${read}, not ${chipHeightPx} and full corners.`;
  return { passed: false, code: "FILTER_CHIP_LOOK", note };
}

/** Reads the first Hub chip's look on the Agents list; see {@link readChipLook}. */
export function filterChipLook(
  context: StepContext,
  where: string,
  waitMs: number,
): Promise<StepOutcome> {
  return readChipLook(context, where, firstFilterChip, waitMs);
}

/**
 * Reads the first chip of the Inbox's project line (`kit.filter-chip`, `inbox.project-line`):
 * 32px least height and a full pill, as {@link readChipLook} does.
 */
export function projectChipLook(
  context: StepContext,
  where: string,
  waitMs: number,
): Promise<StepOutcome> {
  return readChipLook(context, where, firstProjectChip, waitMs);
}
