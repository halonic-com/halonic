import { useId } from "react";
import { Button } from "../button/button.tsx";
import type { GridNavigation } from "../grid-navigation/use-grid-navigation.ts";
import { MoreIcon } from "../icons/more-icon.tsx";
import { CheckCell, checkColumnWidth } from "./check-cell.tsx";
import { type ListLook, outlineClasses, rowLines } from "./list-lines.ts";
import {
  plainCorners,
  plainFillMarks,
  plainRowLabel,
  plainStateClasses,
  type RowStateClasses,
} from "./list-plain.ts";
import { HoverActionCell } from "./list-plain-action.tsx";
import type { AnyListRow, ListColumn, ListSelection } from "./list-props.ts";
import { RowContent } from "./row-content.tsx";
import { rowHandlers } from "./row-handlers.ts";
import { describesRow } from "./row-parts.tsx";

/*
 * One row of a List: its checkbox cell, main cell and More cell, with their fills, lines, corners
 * and focus ring. Split out of list.tsx, which keeps the grid, the groups and the states around it.
 */

/**
 * `fill` goes on the cells, not the row, so the corner cells' radius keeps it inside the box.
 * Selected also has the 2px accent bar on the main cell and, on the row, a high-contrast outline:
 * on the cells it would draw a line between the main cell and the More cell. `selected-forced-row`
 * and `outlineClasses` keep that outline over the row's cells (HAL-22197). The current row, the
 * open one, has the muted fill and that outline but no bar, as a plain List's: "open" and "picked"
 * look different, and every list column marks its open row the same way (HAL-22137).
 */
const rowStateClasses = {
  default: {
    fill: "bg-surface transition-colors group-hover:bg-surface-subtle group-active:bg-surface-subtle",
    row: "",
    main: "",
  },
  selected: {
    fill: "bg-accent-soft",
    row: "selected-forced selected-forced-row",
    main: "selected-bar",
  },
  current: { fill: "bg-surface-muted", row: "selected-forced selected-forced-row", main: "" },
  // No hover or press: it can't be opened.
  unavailable: { fill: "bg-surface", row: "", main: "" },
  // No hover or press: a click does nothing, as there's no `onOpen` and no selection.
  inert: { fill: "bg-surface", row: "", main: "" },
} as const;

/**
 * The More button's column. The button is always there, dimmed (`fg-muted`, the ghost button's
 * colour) until it's hovered. The cell is part of the row: its line and fills reach the box's edge.
 */
export const moreClasses = {
  desktop: { width: "w-10 touch:w-13", padding: "pr-2 touch:pr-1" },
  phone: { width: "w-13", padding: "pr-1" },
} as const;

/**
 * In a grouped List each group is its own box, and one table holds them all, so the cells draw the
 * box: the first cell its left edge, the last cell its right edge, the last row its bottom edge.
 * The top edge is the line every row already has. Borders, not fills, so forced colours keep them.
 */
const boxEdgeClasses = {
  start: "border-l border-border",
  end: "border-r border-border",
  bottom: "border-b border-border",
} as const;

/**
 * The keyboard focus ring. With a checkbox or a More column it goes round the whole row while the
 * main cell has focus: the first cell draws its start edge, the last cell its end edge, and every
 * cell its top and bottom. The checkbox has its own ring when it has focus.
 */
function focusClasses(hasCheck: boolean, hasMore: boolean): { main: string; end: string } {
  if (!(hasCheck || hasMore)) {
    return { main: "focus-ring-inset", end: "" };
  }
  if (!hasCheck) {
    return { main: "focus-ring-row-start", end: "focus-ring-row-end" };
  }
  return {
    main: hasMore ? "focus-ring-row-middle" : "focus-ring-row-end",
    end: "focus-ring-row-end",
  };
}

/** The radius of the box's corners, on the cells that sit in them, so their fills stay inside. */
function cornerClasses(
  look: ListLook,
  top: boolean,
  last: boolean,
  side: "left" | "right",
): string {
  if (look === "plain") {
    return plainCorners(side);
  }
  if (look === "flush") {
    return "";
  }
  if (look === "flush-rounded") {
    // Every row, as there's no box: the fill under the pointer is its own 8px shape on the pane.
    return side === "left" ? "rounded-l-sm" : "rounded-r-sm";
  }
  const topCorner = side === "left" ? "rounded-tl-md" : "rounded-tr-md";
  const bottomCorner = side === "left" ? "rounded-bl-md" : "rounded-br-md";
  return `${top ? topCorner : ""} ${last ? bottomCorner : ""}`;
}

/**
 * The row's own classes. A row with the high-contrast outline also takes the radius of its corner
 * cells: an outline follows its own element's corners, so in forced colours it runs along a
 * rounded row's edge and a bordered box's curve instead of crossing them square.
 */
function rowClasses(look: ListLook, place: RowPlace, state: RowStateClasses): string {
  if (state.row === "") {
    return "group";
  }
  const { top, last } = place;
  return `group ${state.row} ${cornerClasses(look, top, last, "left")} ${cornerClasses(look, top, last, "right")}`;
}

/**
 * A selected corner row's bar starts 8px from the box's edge, not 6px, so it stays inside the
 * border's 11px inner curve.
 */
function cornerBarClasses(look: ListLook, top: boolean, last: boolean): string {
  if (look !== "bordered") {
    return "";
  }
  return [top ? "after:top-2" : "", last ? "after:bottom-2" : ""].filter(Boolean).join(" ");
}

type RowStateName = keyof typeof rowStateClasses & keyof typeof plainStateClasses;

/** A picked row that is also the open one keeps the picked look: the selection is what a click changes. */
function rowState(options: {
  readonly isUnavailable: boolean;
  readonly isInert: boolean;
  readonly isSelected: boolean;
  readonly isCurrent: boolean;
}): RowStateName {
  if (options.isUnavailable) {
    return "unavailable";
  }
  if (options.isSelected) {
    return "selected";
  }
  if (options.isCurrent) {
    return "current";
  }
  return options.isInert ? "inert" : "default";
}

/**
 * How a row marks its muted fill, so an Avatar's neutral tile on it steps up with `on-muted:`
 * (`kit.avatar-on-row-fill`): a plain row as `plainFillMarks` says, and the current row of any
 * other List, which has the muted fill too.
 */
function fillMarks(look: ListLook, stateName: RowStateName): Record<string, string> {
  if (look === "plain") {
    return plainFillMarks[stateName];
  }
  return stateName === "current" ? { "data-fill": "muted" } : {};
}

function cursorOf(isUnavailable: boolean, isInert: boolean): string {
  if (isUnavailable) {
    return "cursor-not-allowed";
  }
  // pointer-check-ignore: an inert row does nothing on a click, so it keeps the arrow.
  return isInert ? "cursor-default" : "cursor-pointer";
}

/** Where a row sits in its box. */
export interface RowPlace {
  /** The first row of its box or group: no line above it, unless the cells draw the box. */
  readonly first: boolean;
  /** The row sits in the box's top corners: no heading inside the box above it. */
  readonly top: boolean;
  /** The last row of its box or group, in the box's bottom corners. */
  readonly last: boolean;
  /** The cells draw the box's edges: a bordered List with groups. */
  readonly boxed: boolean;
}

interface CellOptions extends RowPlace {
  readonly look: ListLook;
  readonly state: RowStateClasses;
  readonly hasCheck: boolean;
  readonly hasMore: boolean;
}

/** The fill, line, edges, corners, selected bar and focus ring of each of a row's cells. */
function cellClasses(options: CellOptions): { start: string; main: string; end: string } {
  const { look, first, top, last, boxed, state, hasCheck, hasMore } = options;
  // In a drawn box the first row's line is the box's top edge.
  const lines = rowLines(look, first && !boxed);
  const bottom = boxed && last ? boxEdgeClasses.bottom : "";
  const bar = state.main === "" ? "" : `${state.main} ${cornerBarClasses(look, top, last)}`;
  const focus = focusClasses(hasCheck, hasMore);
  const outline = outlineClasses(state.row !== "", hasCheck, hasMore);
  // The row's first cell carries the line from 16px in a flush list, the left corners and the bar.
  const start = `${state.fill} ${bar} ${lines.main} ${bottom} ${boxed ? boxEdgeClasses.start : ""} ${cornerClasses(look, top, last, "left")}`;
  const right = `${cornerClasses(look, top, last, "right")} ${boxed ? boxEdgeClasses.end : ""}`;
  const main = hasCheck ? `${state.fill} ${lines.more} ${bottom}` : start;
  return {
    start: `${start} focus-ring-row-start ${outline.start}`,
    main: `${focus.main} ${main} ${hasMore ? "" : right} ${outline.main}`,
    end: `${state.fill} ${focus.end} ${lines.more} ${bottom} ${right} ${outline.end}`,
  };
}

/** What every row of a List shares. */
export interface RowShared<Id extends string> {
  readonly look: ListLook;
  readonly phone: boolean;
  readonly dense: boolean;
  /** The List's `chevrons`: on a phone the rows end in a chevron. */
  readonly chevrons: boolean | undefined;
  readonly hasMore: boolean;
  readonly hasCheck: boolean;
  /** A `plain` List with a row's `hoverAction`: every row gets the action's cell. */
  readonly hasHoverAction: boolean;
  /** The grid's columns for actions, between the main cell and the More button. */
  readonly actionColumns: number;
  readonly grid: GridNavigation;
  readonly onOpen: ((id: Id) => void) | undefined;
  readonly onOpenInNewTab: ((id: Id) => void) | undefined;
  readonly onAltOpen: ((id: Id) => void) | undefined;
  readonly selection: ListSelection<Id> | undefined;
  /** The list's `current` row. */
  readonly current: Id | undefined;
  /** The list's columns, when it has them. */
  readonly columns: readonly ListColumn[] | undefined;
}

/** The props of `Row`: the row, where it sits, and what every row shares. */
export interface RowProps<Id extends string> {
  readonly row: AnyListRow<Id>;
  readonly place: RowPlace;
  readonly shared: RowShared<Id>;
}

/** A click on the row does nothing: the List has no `onOpen` and no selection, or the row is `inert`. */
export function isRowInert<Id extends string>(
  row: AnyListRow<Id>,
  shared: Pick<RowShared<Id>, "onOpen" | "selection">,
): boolean {
  return row.inert === true || (shared.onOpen === undefined && shared.selection === undefined);
}

/** What a click, Enter and Space call. An inert row gets none, so they do nothing. */
function rowActions<Id extends string>(shared: RowShared<Id>, isInert: boolean) {
  if (isInert) {
    return {
      onOpen: undefined,
      onOpenInNewTab: undefined,
      onAltOpen: undefined,
      onToggle: undefined,
    };
  }
  return {
    onOpen: shared.onOpen,
    onOpenInNewTab: shared.onOpenInNewTab,
    onAltOpen: shared.onAltOpen,
    onToggle: shared.selection?.onToggle,
  };
}

/** The main cell takes focus first, also after a checkbox cell. */
export function firstFocusColumn(hasCheck: boolean): number {
  return hasCheck ? 1 : 0;
}

/**
 * The grid's columns and their widths. The table's layout is fixed, so without them the first
 * row sets the widths, and a group's heading, one cell across them all, would split them evenly.
 */
export function ListColumns({
  hasCheck,
  hasMore,
  hasHoverAction,
  phone,
}: {
  readonly hasCheck: boolean;
  readonly hasMore: boolean;
  readonly hasHoverAction: boolean;
  readonly phone: boolean;
}) {
  return (
    <colgroup>
      {hasCheck ? <col className={checkColumnWidth} /> : null}
      <col />
      {hasHoverAction ? <col className="w-0" /> : null}
      {hasMore ? <col className={moreClasses[phone ? "phone" : "desktop"].width} /> : null}
    </colgroup>
  );
}

/** One row of the List's grid. */
export function Row<Id extends string>({ row, place, shared }: RowProps<Id>) {
  const { look, phone, dense, hasMore, hasCheck, grid, selection } = shared;
  const isSelected = selection?.selected.has(row.id) === true;
  const isCurrent = shared.current === row.id;
  const isUnavailable = row.unavailable !== undefined;
  const reasonId = useId();
  // Being current only changes the row's look: its `aria-selected` and checkbox follow the selection.
  const isInert = isRowInert(row, shared);
  const states = look === "plain" ? plainStateClasses : rowStateClasses;
  const stateName = rowState({ isUnavailable, isInert, isSelected, isCurrent });
  const state = states[stateName];
  const cells = cellClasses({ look, ...place, state, hasCheck, hasMore });
  const label = look === "plain" ? plainRowLabel(row.label, row.unread) : row.label;
  const mainColumn = firstFocusColumn(hasCheck);
  const mainCell = grid.cell(row.id, mainColumn);
  const more = moreClasses[phone ? "phone" : "desktop"];
  const { onClick, onAuxClick, onKeyDown } = rowHandlers({
    id: row.id,
    isUnavailable,
    ...rowActions(shared, isInert),
  });

  return (
    <tr
      data-row-id={row.id}
      aria-selected={selection === undefined ? undefined : isSelected}
      aria-current={isCurrent ? true : undefined}
      aria-disabled={isUnavailable ? true : undefined}
      {...fillMarks(look, stateName)}
      className={rowClasses(look, place, state)}
    >
      {hasCheck && selection !== undefined ? (
        <CheckCell
          row={row}
          selection={selection}
          isSelected={isSelected}
          reasonId={reasonId}
          grid={grid}
          className={cells.start}
        />
      ) : null}
      {/* pointer-check-ignore: cursorOf() below gives the cell its cursor. */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: its tabIndex comes from grid.cell(), which Biome can't see */}
      <td
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a cell of the grid above
        role="gridcell"
        {...mainCell}
        // Only its own focus: focus moving to one of the row's actions, inside it, bubbles here.
        onFocus={(event) => {
          if (event.target === event.currentTarget) {
            mainCell.onFocus();
          }
        }}
        // Also on the cell, where focus is, so a screen reader says the row is the current one.
        aria-current={isCurrent ? true : undefined}
        aria-label={shared.columns === undefined ? label : undefined}
        aria-describedby={describesRow(row) ? reasonId : undefined}
        className={`p-0 ${cells.main} ${cursorOf(isUnavailable, isInert)}`}
        onClick={onClick}
        onAuxClick={onAuxClick}
        onKeyDown={onKeyDown}
      >
        <RowContent
          row={row}
          phone={phone}
          dense={dense}
          plain={look === "plain"}
          chevron={phone && shared.chevrons === true}
          reasonId={reasonId}
          afterCheck={hasCheck}
          columns={shared.columns}
          actionCell={(index) => grid.cell(row.id, mainColumn + 1 + index)}
        />
      </td>
      <HoverActionCell
        row={row}
        grid={grid}
        mainColumn={mainColumn}
        shown={shared.hasHoverAction}
      />
      {hasMore ? (
        <MoreCell
          row={row}
          dense={dense}
          grid={grid}
          column={mainColumn + 1 + shared.actionColumns}
          className={`${cells.end} ${more.width} ${more.padding}`}
        />
      ) : null}
    </tr>
  );
}

interface MoreCellProps<Id extends string> {
  readonly row: AnyListRow<Id>;
  readonly dense: boolean;
  readonly grid: GridNavigation;
  /** The More button's column: after the main cell's, and after a checkbox's and the actions'. */
  readonly column: number;
  readonly className: string;
}

/** The row's More button, or an empty cell when another row has one and this row doesn't. */
function MoreCell<Id extends string>({ row, dense, grid, column, className }: MoreCellProps<Id>) {
  return (
    <td className={`p-0 text-right ${className}`}>
      {row.more === undefined ? null : (
        <Button
          variant="ghost"
          // 28px, so the button stays clear of a 32px row's lines; its 36px ring overlaps them
          // and isn't clipped.
          size={dense ? "sm" : "md"}
          icon={<MoreIcon />}
          label={row.more.label}
          onClick={row.more.onClick}
          {...grid.cell(row.id, column)}
        />
      )}
    </td>
  );
}
