import { checkColumnWidth } from "./check-cell.tsx";
import type { ListLook } from "./list-lines.ts";
import type { ListColumn } from "./list-props.ts";
import { moreClasses } from "./list-row.tsx";
import { columnKey, columnsPadding, columnWidthClasses } from "./row-columns.tsx";

/** Props for {@link ColumnNames}. */
export interface ColumnNamesProps {
  /** The List's columns, if it has any. */
  readonly columns: readonly ListColumn[] | undefined;
  /** On a phone the rows always stack their columns, so there are no names. */
  readonly phone: boolean;
  /** How many rows the List has: with none there's nothing to name. */
  readonly rows: number;
  /** The List has a checkbox column before its rows' main cells. */
  readonly hasCheck: boolean;
  /** The List has a More column after its rows' main cells. */
  readonly hasMore: boolean;
  /** The List's look: only a bordered one draws a box round each group, which the names allow for. */
  readonly look: ListLook;
  /** The List has groups: in a bordered one the rows' cells then draw each group's box. */
  readonly grouped: boolean;
}

/**
 * The line under the names, a pseudo-element: a border, not a fill, so forced colours keep it. It
 * reaches 52px past the names at both ends, further than a checkbox or a More column is wide, and
 * the row cuts it at the List's edges, so it runs under those columns too.
 */
const nameLine =
  "relative after:absolute after:bottom-0 after:-inset-x-13 after:h-0 after:border-b after:border-border";

/**
 * The names over a List's columns (`kit.list-column-names`), for the eye: each row's `label`
 * already says them to a screen reader, so the row of names is hidden from it, as the columns are.
 *
 * It stands over the table, not in it, so the grid keeps its rows. A spacer as wide as the
 * checkbox column and one as wide as the More column leave the names exactly a row's main cell,
 * which is what `@list-wide:` measures in both: the names show when the rows draw their columns
 * side by side, and take no room while the rows stack them. The widths, the gap and the padding
 * are the rows' own, so each name starts where its column does.
 *
 * It draws nothing when no column has a name, on a phone and while the List has no rows.
 */
export function ColumnNames(props: ColumnNamesProps) {
  const { columns, phone, rows, hasCheck, hasMore } = props;
  const named = columnsToName(columns, { phone, rows });
  if (named === undefined) {
    return null;
  }
  return (
    // Cuts the line at the List's edges. Nothing here takes focus, so no focus ring is cut.
    <div className="flex overflow-hidden">
      {hasCheck ? <span className={`shrink-0 ${checkColumnWidth}`} /> : null}
      <div
        aria-hidden="true"
        data-part="column-names"
        className={`@container min-w-0 flex-1 ${boxEdges(props)}`}
      >
        <div
          className={`hidden min-h-9 items-center gap-3 text-caption text-fg-subtle @list-wide:flex ${nameLine} ${columnsPadding(hasCheck, false)}`}
        >
          {named.map((column) => (
            <span key={columnKey(column)} className={`truncate ${columnWidthClasses[column.kind]}`}>
              {column.name}
            </span>
          ))}
        </div>
      </div>
      {hasMore ? <span className={`shrink-0 ${moreClasses.desktop.width}`} /> : null}
    </div>
  );
}

/**
 * In a bordered List with groups a row's main cell draws the group's box: its left edge unless a
 * checkbox cell comes first, its right edge unless a More cell follows. Each edge takes 1px of the
 * cell, so the names leave the same 1px, unseen, and stay exactly a main cell's inside.
 */
function boxEdges({ look, grouped, hasCheck, hasMore }: ColumnNamesProps): string {
  if (look !== "bordered" || !grouped) {
    return "";
  }
  return `border-transparent ${hasCheck ? "" : "border-l"} ${hasMore ? "" : "border-r"}`;
}

/**
 * The columns a List draws its row of names for, or none: when no column has a name, on a phone,
 * whose rows always stack their columns, and while the List has no rows, so nothing to name.
 */
function columnsToName(
  columns: readonly ListColumn[] | undefined,
  list: { readonly phone: boolean; readonly rows: number },
): readonly ListColumn[] | undefined {
  if (columns === undefined || list.phone || list.rows === 0) {
    return undefined;
  }
  return columns.some((column) => column.name !== undefined) ? columns : undefined;
}
