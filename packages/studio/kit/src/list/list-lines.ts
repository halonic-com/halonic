/**
 * A bordered List in its box, a `flush` one (the phone's form), a `flush-rounded` one (flush rows
 * that stand on a pane with room at their sides, as the Runs table's), or a `plain` one: rounded
 * rows 4px apart with no box or lines, as `PlainList`'s.
 */
export type ListLook = "bordered" | "flush" | "flush-rounded" | "plain";

/** A row's line: `main` on its first cell, `more` on the cells after it. */
export interface RowLines {
  readonly main: string;
  readonly more: string;
}

/**
 * A `flush-rounded` row's line, a pseudo-element: a border, not a fill, so forced colours keep it.
 * It lies over the cell's inset focus ring, so it goes while the row has keyboard focus: the
 * ring's bottom edge stays whole and stands in for it.
 */
const pseudoLine =
  "relative before:absolute before:h-0 before:border-t before:border-border row-focus:before:hidden";

/**
 * The 1px line above every row but the first. In a flush list it starts at 16px, with the text.
 * A `flush-rounded` list draws it below every row instead, and never as a cell's own border, which
 * would bend round the cell's corners. Shared by the real rows and the skeleton rows, so the two
 * line up.
 */
export const lineClasses = {
  bordered: { main: "border-t border-border", more: "border-t border-border" },
  flush: {
    // A border, not a fill, so forced colours keep it.
    main: "relative before:absolute before:top-0 before:right-0 before:left-4 before:h-0 before:border-t before:border-border",
    more: "border-t border-border",
  },
  "flush-rounded": {
    main: `${pseudoLine} before:bottom-0 before:right-0 before:left-4`,
    more: `${pseudoLine} before:bottom-0 before:right-0 before:left-0`,
  },
  plain: { main: "", more: "" },
} as const satisfies Record<ListLook, RowLines>;

const noLines: RowLines = { main: "", more: "" };

/**
 * The line of one row. A row with nothing above it in its box or group (`first`) has no line, as
 * its line is the one above it; a `flush-rounded` row's line is below it, so every row has one,
 * a group's last too (`kit.list-flush-rounded`).
 */
export function rowLines(look: ListLook, first: boolean): RowLines {
  return first && look !== "flush-rounded" ? noLines : lineClasses[look];
}

/**
 * A row with the high-contrast outline keeps it over its cells' fills (`theme-selection.css`). In
 * forced colours every cell goes under the row's own outline. With more contrast the cells draw
 * it, each its part of the row's edge, like the focus ring's.
 */
export function outlineClasses(
  outlined: boolean,
  hasCheck: boolean,
  hasMore: boolean,
): { start: string; main: string; end: string } {
  if (!outlined) {
    return { start: "", main: "", end: "" };
  }
  const afterCheck = hasMore ? "selected-outline-middle" : "selected-outline-end";
  const alone = hasMore ? "selected-outline-start" : "selected-outline-whole";
  return {
    start: "selected-outline-under selected-outline-start",
    main: `selected-outline-under ${hasCheck ? afterCheck : alone}`,
    end: "selected-outline-under selected-outline-end",
  };
}

/**
 * The box round a bordered List, real or loading. Not `overflow-hidden`, which would cut the focus
 * rings of the first and last rows: the corner cells carry the radius instead.
 */
export const boxClasses: Record<ListLook, string> = {
  bordered: "rounded-md border border-border",
  flush: "",
  "flush-rounded": "",
  plain: "",
};

/**
 * A plain List's row without an avatar, real or loading: at least 56px with 6px above and below,
 * so a title over a meta line makes exactly 56px and the rows don't move when they arrive
 * (HAL-20958, `kit.plain-row-size`).
 */
export const PLAIN_ROW_WITHOUT_AVATAR = "min-h-14 py-1.5";
