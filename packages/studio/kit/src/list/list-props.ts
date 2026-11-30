import type { MouseEvent, ReactNode, Ref } from "react";
import type { ListHeadingLayout, ListHeadingTone } from "../list-heading/list-heading.tsx";
import type { PlainRowAction } from "../plain-list/plain-list.tsx";
import type { PlainRowUnread } from "../plain-list/unread-mark.tsx";
import type { ListEmpty } from "./empty-list.tsx";
import type { ListSkeletonShape } from "./list-skeleton.tsx";

/** What every List row has, with or without columns. */
interface ListRowBase<Id extends string> {
  /** Stable, never the index: focus and selection follow it. */
  readonly id: Id;
  readonly title: string;
  /**
   * One line under the title, cut with an ellipsis unless the row wraps. Usually words; a node
   * when part of it needs other words for a screen reader, as a glyph does.
   */
  readonly meta?: ReactNode;
  /**
   * A 20px icon before the text, 16px in a `dense` row as in a Menu item. Hidden from screen
   * readers: the title names the row.
   */
  readonly icon?: ReactNode;
  /**
   * A 28px avatar before the text, in place of the icon, or a setup step's 24px circle; 48px in a
   * `plain` List, so pass an `Avatar` with `size="sidebar"` there. Hidden from screen readers too.
   */
  readonly avatar?: ReactNode;
  /** The "More" icon button. Its label names the row: "More actions for Sorter". */
  readonly more?: {
    readonly label: string;
    readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  };
  /**
   * The row can't be used now: still readable and focusable, but it can't be opened or selected.
   * The reason takes the meta line's place and screen readers hear it with the row.
   */
  readonly unavailable?: ListRowUnavailable;
  /**
   * The row has a problem: the reason takes the meta line's place in `danger`, and a `danger`
   * chip takes the trailing part's place, or the first `status` column's. The row stays
   * openable, so it can be fixed.
   */
  readonly error?: {
    readonly reason: string;
    readonly chip: string;
    /**
     * Whether the chip has its dot. Left out, it's `true`. `false` for a state that's over, as a
     * failed run's: a dot means live (Running, Needs you), and the chip's word still says it.
     */
    readonly dot?: boolean;
  };
}

/** One item in a List: an agent, a routine, a file in a picker. */
export interface ListRow<Id extends string = string> extends ListRowBase<Id> {
  /** On the right: a status chip or a value. */
  readonly trailing?: ReactNode;
  /**
   * The sentence a screen reader hears for the row, in its own order and words, as the sample
   * card's "Step 2 of 3: See what it did, not done". Without it they hear the title, the meta line
   * and the trailing part.
   */
  readonly label?: string;
  /**
   * The title in `fg-muted`, as a done setup step's (`SetupSteps`): it's finished. Not struck
   * through, which reads as "cancelled".
   */
  readonly muted?: boolean;
  /**
   * The title wraps onto more lines instead of being cut, as Home's Recent runs' "Support reply ·
   * run 2ff090", whose end is what tells two rows apart (HAL-13305). The meta line stays cut. In a
   * `plain` List it takes at most two 20px lines, then is cut, so the row stays 72px (HAL-20018).
   */
  readonly wrapTitle?: boolean;
  /**
   * A short part at the title line's end, never cut, in `fg-muted`: the Runs app's start time or
   * "7 min" (HAL-18594 rev 3). Hidden from screen readers like the rest: the `label` says it.
   */
  readonly titleEnd?: ReactNode;
  /**
   * The meta line wraps onto a second line, then is cut with an ellipsis, as the Inbox's "Support
   * reply · run 891b5a · a person step · Waiting 1 h", whose end is what the row is for (HAL-15126).
   * A `plain` List's row with an avatar keeps it on one line, so the row stays 72px: give the end
   * as `metaEnd` there. A plain row without one, as Changes' icon rows, wraps and grows.
   */
  readonly wrapMeta?: boolean;
  /**
   * The meta line's end, never cut, as the Inbox's " · Waiting 1 h" (HAL-20018): on one line only
   * the text before it is cut; when the line wraps, it follows the text. An error's or an
   * unavailable row's reason takes the whole line's place, end and all.
   */
  readonly metaEnd?: string;
  /**
   * A click, Enter or Space on the row does nothing, as a done setup step's: no hover or press tint
   * and the default cursor. It still takes focus with the arrows and is read as usual, but Tab
   * enters the List at the first row that isn't inert.
   */
  readonly inert?: boolean;
  /**
   * The title and the meta line wrap at any width instead of being cut, as a setup step's: the row
   * grows, and its icon or avatar stays at the top, beside the title.
   */
  readonly wrap?: boolean;
  /**
   * Screen readers hear the meta line as the row's description, after its `label`, as a setup
   * step's hint: "Step 2 of 3: Approve or reject the reply, not done. The run waits for you
   * before it finishes."
   */
  readonly metaDescribes?: boolean;
  /**
   * A part under the meta line, in the text column, as a setup step's WaitingLine while it checks
   * something. It isn't in the row's name: a status line inside it speaks for itself.
   */
  readonly under?: ReactNode;
  /**
   * Text buttons under the meta line, as a setup step's ways out of a problem: Check again, Open
   * Models, Something wrong?. Each is a cell of the grid after the main cell, so → reaches them
   * and the List stays one Tab stop. A click on one doesn't open the row.
   */
  readonly actions?: readonly ListRowAction[];
  /**
   * Unread, in a `plain` List, as the Inbox's new items: a semibold title, a full-colour meta line
   * and `PlainRow`'s blue dot or count at its end, with its words for screen readers. Read rows
   * leave it out. With a `label`, the kit adds the words to it.
   */
  readonly unread?: PlainRowUnread;
  /**
   * In a `plain` List, one action in the end column's place while the pointer is on the row or the
   * row has focus, as `PlainRow`'s: the Inbox's Mark as unread. It covers the trailing part with
   * the row's fill, and it is a cell of the grid after the row's `actions`, so → reaches it.
   */
  readonly hoverAction?: PlainRowAction;
  readonly tag?: never;
  readonly cells?: never;
  readonly child?: never;
}

/** One of a row's text buttons: "Check again". */
export interface ListRowAction {
  /** A verb or a question that says what happens. Unique in its row: it's the button's key. */
  readonly label: string;
  readonly onClick: () => void;
}

/** One item in a List with `columns`: a run in the Runs list. */
interface ListColumnsRowBase<Id extends string> extends ListRowBase<Id> {
  /** An outline tag after the title, never cut: "Test". */
  readonly tag?: ReactNode;
  /** The row's value in each column, by the column's `key`. */
  readonly cells?: Readonly<Record<string, ListCell>>;
  /** A chip goes in a `status` column instead. */
  readonly trailing?: never;
  readonly muted?: never;
  readonly wrapTitle?: never;
  readonly titleEnd?: never;
  readonly wrapMeta?: never;
  readonly metaEnd?: never;
  readonly inert?: never;
  readonly wrap?: never;
  readonly metaDescribes?: never;
  readonly under?: never;
  readonly actions?: never;
  readonly unread?: never;
  readonly hoverAction?: never;
}

/** A row on its own: its `label` is optional. */
interface ListColumnsRowAlone {
  readonly child?: undefined;
  /**
   * The sentence a screen reader hears for the row, in its own order and words, as microcopy
   * 19.3's "Run 01JD8Q, Support reply, needs you, …". The columns are hidden from screen readers;
   * without it they hear the title and the meta line.
   */
  readonly label?: string;
}

/**
 * A row that belongs to the row above it, as a branch or a for-each item under its step: indented
 * 24px, so it doesn't look like a step of its own. The indent is only for eyes, so its `label` is
 * required and must name the parent: "Branch Refund, in the step Check the order".
 */
interface ListColumnsRowChild {
  readonly child: true;
  readonly label: string;
}

/** One item in a List with `columns`: a run in the Runs list, or a child row under a step. */
export type ListColumnsRow<Id extends string = string> = ListColumnsRowBase<Id> &
  (ListColumnsRowAlone | ListColumnsRowChild);

/** Either kind of row, as the List's own parts take them. */
export type AnyListRow<Id extends string = string> = ListRow<Id> | ListColumnsRow<Id>;

/**
 * A column's kind sets its width, alignment, type and what happens when it doesn't fit, so every
 * columned List looks the same (spec HAL-6764):
 * - `status`, 120px: a StatusChip, never cut.
 * - `code`, 64px: a short id in `text-code`, never cut.
 * - `main`, the rest and at least 200px: the row's icon, title, tag and meta line.
 * - `text`, 192px: a short phrase, up to two lines.
 * - `time`, 96px, right-aligned: a time over its detail, never cut.
 */
export type ListColumnKind = "status" | "code" | "main" | "text" | "time";

/** What every column of a List has. */
interface ListColumnBase {
  /**
   * The column's name, "Started by", drawn over the column in a row of names while the columns sit
   * side by side (`kit.list-column-names`). For the eye only: screen readers hear each row's
   * `label`. With no name on any column, the List draws no row of names.
   */
  readonly name?: string;
}

/** One column of a List with columns. Exactly one is `main`, which holds the title. */
export type ListColumn = ListColumnBase &
  (
    | { readonly kind: "main" }
    | { readonly kind: Exclude<ListColumnKind, "main">; readonly key: string }
  );

/** A row's value in one column. */
export interface ListCell {
  readonly value: ReactNode;
  /** Only a `time` column draws it, under the value: "took 2 min". */
  readonly detail?: string;
}

/** Why a row can't be used right now: "Waiting for the model to download". */
export interface ListRowUnavailable {
  /** The visible text. Unlike the Button's, the List draws it, so it's the text and not an `id`. */
  readonly reason: string;
}

/** The rows the user has picked. The screen keeps the set; Space toggles a row. */
export interface ListSelection<Id extends string = string> {
  readonly selected: ReadonlySet<Id>;
  readonly onToggle: (id: Id) => void;
  /** More than one row at a time, as staging files in Changes. */
  readonly multiple?: boolean;
  /**
   * The verb that names a row's checkbox, in a list that also opens rows: "Stage" names it
   * "Stage classifier.ts". Default "Select".
   */
  readonly verb?: string;
}

/**
 * Rows under one heading, as the Runs list's days: "Today", "Yesterday". Each group is its own box,
 * and the whole list stays one grid with one Tab stop. A List with `columns` takes
 * `ListGroup<Id, ListColumnsRow<Id>>`.
 */
export interface ListGroup<Id extends string = string, Row extends AnyListRow<Id> = ListRow<Id>> {
  /**
   * Stable, never the index: "2026-11-12". The heading's row takes the id `group-heading:<id>`,
   * next to the rows' ids, so no row's id may start with `group-heading:`.
   */
  readonly id: string;
  /**
   * Drawn with ListHeading, between the boxes. ↑ ↓ pass over it. Its level is the List's
   * `groupHeadingLevel` unless it names its own, as a group that sits inside the one above it.
   */
  readonly heading: {
    readonly name: string;
    readonly detail?: ReactNode;
    readonly headingLevel?: 2 | 3 | 4;
    readonly tone?: ListHeadingTone;
    /** `end` for a chip `detail`, such as a count (see `ListHeading`). */
    readonly layout?: ListHeadingLayout;
  };
  /** A group with no rows isn't drawn, heading and all. */
  readonly rows: readonly Row[];
}

interface ListBase<Id extends string> {
  /**
   * Enter or a click on a row. Without it, a click toggles the selection. With a `selection` too,
   * each row starts with a checkbox cell, so a mouse or a finger can select without opening.
   */
  readonly onOpen?: (id: Id) => void;
  /**
   * Ctrl Enter (⌘ Enter on a Mac), a Ctrl-click (⌘-click) or a middle click, as the Runs list
   * opens a run in a new tab. Without it those do nothing, as in the Changes file list.
   */
  readonly onOpenInNewTab?: (id: Id) => void;
  /**
   * An Alt-click or Alt Enter (⌥ on a Mac) on a row, as the Agents list shows an agent in chat
   * (flow-assistant 5.7). Without it those do nothing. A middle click with Alt held does nothing.
   */
  readonly onAltOpen?: (id: Id) => void;
  readonly selection?: ListSelection<Id>;
  /**
   * The row whose item shows beside the list, as the Inbox's open item: it has the selected look
   * and `aria-current`. Only its look changes: it isn't selected, so with a `selection` its
   * `aria-selected` and checkbox still follow the selection. Enter and a click still call `onOpen`.
   */
  readonly current?: Id;
  /**
   * No outer border or radius and lines from 16px. On by default on a phone. `"rounded"` is for a
   * flush List that stands on a pane with room at its sides, as the Runs table (HAL-22167): a
   * row's fill then has 8px corners, and every row has its line below it, a group's last too.
   * Rows that run to their container's edge, as a phone's or a column's, keep `true`.
   */
  readonly flush?: boolean | "rounded";
  /**
   * Rows as `PlainList`'s, as the Inbox's Needs you (HAL-19192): no box or lines, each row rounded
   * and 4px apart, a regular title, and the muted fill on hover and on the `current` row. Its rows
   * are a sidebar's bigger ones (HAL-19735, HAL-20675): exactly 72px (one with `wrap`, an error,
   * `under` or `actions` may grow), a 48px avatar, a 15px title over a 14px meta line. It wins over
   * `flush`, on a phone too.
   */
  readonly plain?: boolean;
  /**
   * The Empty state shown in place of the rows when there are none: "No agents yet". The
   * heading stays. Its title is one level below the List's heading unless it names its own.
   */
  readonly empty?: ListEmpty;
  /** The skeleton rows' shape, so they look like the rows that are coming. */
  readonly skeleton?: ListSkeletonShape;
  /** Try again, offered once it has loaded for 10 seconds. */
  readonly onRetry?: () => void;
}

/** A list of rows, in one box. */
interface ListOfRows<Id extends string, Row extends AnyListRow<Id>> extends ListBase<Id> {
  readonly rows: readonly Row[];
  /** The heading's level. Default 2. */
  readonly headingLevel?: 2 | 3 | 4;
  readonly groups?: never;
  readonly groupHeadingLevel?: never;
}

/** A list named by its heading, the box's first line (18.3). */
interface ListWithHeading<Id extends string, Row extends AnyListRow<Id>>
  extends ListOfRows<Id, Row> {
  readonly heading: {
    readonly name: string;
    readonly detail?: ReactNode;
    /** For code that moves focus to the heading (see `ListHeading`). */
    readonly headingRef?: Ref<HTMLHeadingElement>;
  };
  readonly label?: never;
}

/** A list without a heading, named by a label: "Agents". */
interface ListWithLabel<Id extends string, Row extends AnyListRow<Id>> extends ListOfRows<Id, Row> {
  readonly label: string;
  readonly heading?: never;
}

/**
 * A list of groups, each under its own heading, named by a label: "Runs". It has no heading of its
 * own: the groups' headings are its headings.
 */
interface ListWithGroups<Id extends string, Row extends AnyListRow<Id>> extends ListBase<Id> {
  readonly groups: readonly ListGroup<Id, Row>[];
  /** The groups' headings' level. Default 3, as the Runs list's days (a11y 13.1). */
  readonly groupHeadingLevel?: 2 | 3 | 4;
  readonly label: string;
  readonly rows?: never;
  readonly heading?: never;
  /** The List has no heading of its own: `groupHeadingLevel` sets the groups'. */
  readonly headingLevel?: never;
}

/** A list always has a name: a `heading` or a `label`, never both. */
type ListShape<Id extends string, Row extends AnyListRow<Id>> =
  | ListWithHeading<Id, Row>
  | ListWithLabel<Id, Row>
  | ListWithGroups<Id, Row>;

/** A List without columns: its rows have a `trailing` part, and it can be dense. */
interface WithoutColumns {
  readonly columns?: never;
  /** 32px rows, for menus and pickers; 48px on a phone. */
  readonly dense?: boolean;
  /**
   * Each row opens a page of its own, as History's versions. On a phone each row then ends in a
   * chevron, and its trailing chip starts its meta line. Desktop rows don't change.
   */
  readonly chevrons?: boolean;
}

/** A List with columns: its rows are `ListColumnsRow`s, with `cells` in place of `trailing`. */
interface WithColumns {
  /**
   * The rows' columns, in order, as the Runs list: status, run, what ran, started by, when. Side by
   * side when a row's main cell is at least 800px wide; below that, and on a phone, each row
   * stacks them on three lines. Exactly one is `main`, and each other key is used once.
   */
  readonly columns: readonly ListColumn[];
  /** A columned row is never 32px: it holds a title over a meta line. */
  readonly dense?: never;
  /** A columned row's right edge holds its chips. */
  readonly chevrons?: never;
}

/**
 * A List that can load says what's loading: there's no "Loading" default, which would tell a
 * screen reader user nothing.
 */
type ListLoading =
  | { readonly loading?: undefined; readonly loadingLabel?: never }
  | {
      /**
       * The rows are on their way: three skeleton rows after 300ms, then "Still loading" after 10
       * seconds (19.3). When loading fails, show the Empty state's `error` tone instead of the
       * List, and focus its title.
       */
      readonly loading: boolean;
      /** What screen readers hear while it loads: "Loading skills". */
      readonly loadingLabel: string;
    };

/**
 * A list always has a name: a `heading` or a `label`, never both. It holds `rows`, or `groups` of
 * rows under their own headings, and its rows are plain or laid out in `columns`.
 */
export type ListProps<Id extends string = string> = (
  | (ListShape<Id, ListRow<Id>> & WithoutColumns)
  | (ListShape<Id, ListColumnsRow<Id>> & WithColumns)
) &
  ListLoading;
