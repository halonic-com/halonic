import type { ReactNode, Ref } from "react";
import { FlagDot, type PlainRowUnread, UnreadMark } from "./unread-mark.tsx";

/** The props of `PlainList`. */
export interface PlainListProps {
  /** What screen readers call the list: "Chats". */
  readonly label: string;
  /** Its `PlainRow`s. */
  readonly children: ReactNode;
  /** For code that fades the rows in once they arrive. */
  readonly listRef?: Ref<HTMLUListElement>;
}

/** A row's text button that shows in place of its time while the row is hovered or focused. */
export interface PlainRowAction {
  /** A verb that says what happens: "Mark as unread". */
  readonly label: string;
  /**
   * What a screen reader or a voice user calls it, when the label alone would repeat on every
   * row: "Mark as unread: Chief". It starts with the label, so it holds the words seen (WCAG 2.5.3).
   */
  readonly spokenLabel?: string | undefined;
  /**
   * An icon in place of the words, in a `plain` List: the button is then only as wide as the time
   * it covers, so the row's text keeps its width, and its label is its tooltip (sketch D on
   * HAL-19192, `kit.list-plain-action-icon`). `PlainRow` keeps the words.
   */
  readonly icon?: ReactNode;
  readonly onClick: () => void;
}

/** The props of `PlainRow`. */
export interface PlainRowProps {
  /** Stable, never the index: tests and code find the row by its `data-row-id`. */
  readonly id: string;
  /**
   * The 48px picture before the text: an `Avatar` with `size="sidebar"`. Decoration. `null` for a
   * row without one, which is 56px high instead of 72px.
   */
  readonly picture: ReactNode;
  /** The row's name. A node, so a search can mark the part it found. Cut with an ellipsis. */
  readonly title: ReactNode;
  /** A short muted part after the title, inside its cut: a channel's size, a chat's source. */
  readonly afterTitle?: string | undefined;
  /** A 6px violet dot after the title while the item waits for the person, read as this label. */
  readonly flag?: string | undefined;
  /** The line under the title. Cut with an ellipsis. */
  readonly line?: ReactNode | undefined;
  /** On the title line's end, never cut: a `TimeStamp`, or text such as "09:30". */
  readonly time?: ReactNode | undefined;
  /** Unread: a semibold title, a full-colour line and a blue count or dot. Read without it. */
  readonly unread?: PlainRowUnread | undefined;
  /** The row whose item is open beside the list: the selected background and `aria-current`. */
  readonly current?: boolean;
  readonly onSelect: () => void;
  /** "Mark as unread": shown in place of the time while the row is hovered or has focus. */
  readonly action?: PlainRowAction | undefined;
}

/**
 * A list of plain rows for a two-pane app's list, the Messenger's chats and the Inbox's items
 * (HAL-19192, `kit.plain-list`): no borders or box, 4px apart. Its rows are a sidebar's bigger
 * ones (HAL-19735, `kit.plain-row-size`): exactly 72px high, a 48px picture, a 15px title over a
 * 14px line, as the new design (HAL-20675). Rows without a picture keep the 56px list row.
 */
export function PlainList({ label, children, listRef }: PlainListProps) {
  return (
    <ul ref={listRef} aria-label={label} className="flex flex-col gap-1">
      {children}
    </ul>
  );
}

/**
 * A hovered or pressed row is filled `surface-subtle`, a step lighter than the open row's
 * `surface-muted`, so the row under the pointer never looks open too (Noah's look check of 0.2.1,
 * HAL-22593). The open row keeps its fill under the pointer.
 */
const rowClasses =
  "flex w-full items-center gap-3 rounded-md px-3 text-start transition-colors duration-(--duration-fast) ease-standard not-aria-[current=true]:hover:bg-surface-subtle not-aria-[current=true]:active:bg-surface-subtle focus-ring aria-[current=true]:bg-surface-muted";

/**
 * A row with a picture is a sidebar's bigger one, exactly 72px with 6px above and below
 * (HAL-20675): its title and line are each cut to one line, so a fixed height never cuts them, and
 * a minimum let rows grow past their height in Preview .440 (HAL-20558). A row without one, such
 * as the Assistant's Recent chats on a phone, keeps the kit's 56px list row (HAL-19949).
 */
const sizeClasses = (picture: ReactNode) =>
  picture === null || picture === undefined ? "min-h-14 py-3" : "h-row py-1.5";

/**
 * A row with an action keeps the hover fill while the pointer is on the action or the row has
 * focus, because the action covers the title's end with that same fill (HAL-19622).
 */
const withActionClasses =
  "not-aria-[current=true]:group-hover:bg-surface-subtle not-aria-[current=true]:group-focus-within:bg-surface-subtle";

/**
 * The action sits over the title's end, so it carries the row's fill, the open row's own on the
 * open row, and covers what's under it.
 * While hidden it takes no clicks, so a tap where hover doesn't apply opens the row instead; it
 * stays in the tab order. Its visible box is 20px high, centred on the time's line in the 72px row
 * (`top-4`, HAL-19735, HAL-20675), so its fill and its inset focus ring end clear of the unread
 * count below; an invisible `after:` area 2px above and below makes the target 24px (WCAG 2.5.8,
 * Sofia, HAL-19706). `pe-1` gives the ring air and `-me-1` keeps the label's end lined up with the
 * time (HAL-19656).
 */
const actionClasses =
  "absolute end-3 -me-1 top-4 inline-flex min-h-5 items-center rounded-sm bg-surface-subtle group-has-[[aria-current=true]]:bg-surface-muted ps-2 pe-1 text-small text-fg-muted opacity-0 pointer-events-none transition-opacity duration-(--duration-fast) hover:text-fg focus-ring-inset after:absolute after:-inset-y-0.5 after:inset-x-0 after:content-[''] group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100";

/**
 * One row of a `PlainList`: its picture, its title over one line, its time on the right and its
 * unread mark under the time (`kit.plain-list`). Unread rows have a semibold title and a
 * full-colour line, read rows a regular title and a muted line; nothing else moves, so the list
 * doesn't jump when a row is read. The row's `action` sits beside the row's button, not in it, so
 * it is a button of its own, reached with Tab after the row.
 *
 * @example
 * <PlainRow id={chat.id} picture={<Avatar name="Chief" size="sidebar" />} title="Chief"
 *   line="Shall I merge #12?" time="09:30" unread={{ label: " unread", count: "2" }} onSelect={open} />
 */
export function PlainRow(props: PlainRowProps) {
  const { id, picture, current = false, onSelect, action, time } = props;
  const hidesTime =
    action === undefined ? "" : "group-hover:invisible group-focus-within:invisible";
  return (
    // The open row marks its muted fill, so the Avatar's tile on it steps up
    // (`kit.avatar-on-row-fill`); a hovered or focused row's subtle fill leaves the tile as it is.
    <li data-row-id={id} data-fill={current ? "muted" : undefined} className="group relative">
      <button
        type="button"
        aria-current={current ? "true" : undefined}
        onClick={onSelect}
        className={`${rowClasses} ${sizeClasses(picture)}${action === undefined ? "" : ` ${withActionClasses}`}`}
      >
        {picture}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline gap-2">
            <RowTitle {...props} />
            {time === undefined ? null : (
              <span className={`shrink-0 whitespace-nowrap text-small text-fg-muted ${hidesTime}`}>
                {time}
              </span>
            )}
          </span>
          <RowLine {...props} />
        </span>
      </button>
      {action === undefined ? null : (
        <button
          type="button"
          aria-label={action.spokenLabel}
          onClick={action.onClick}
          className={actionClasses}
        >
          {action.label}
        </button>
      )}
    </li>
  );
}

/** The title, the part after it and the violet dot, which sits outside the cut so it stays. */
function RowTitle({ title, afterTitle, flag, unread }: PlainRowProps) {
  // 15px, a pixel over the body text, as the sidebar's bigger rows ask (HAL-19735). Semibold (600),
  // not medium (500): only 600 reads as unread (Sofia, HAL-19512).
  const weight = unread === undefined ? "text-reading" : "text-reading font-semibold";
  return (
    <span className="flex min-w-0 flex-1 items-center">
      <span className={`min-w-0 truncate ${weight}`}>
        <bdi>{title}</bdi>
        {afterTitle === undefined ? null : (
          <span className="text-small font-normal text-fg-muted"> · {afterTitle}</span>
        )}
      </span>
      {flag === undefined ? null : <FlagDot label={flag} />}
    </span>
  );
}

/** The line under the title, full colour while unread, and the unread count or dot. */
function RowLine({ line, unread }: PlainRowProps) {
  const colour = unread === undefined ? "text-fg-muted" : "text-fg";
  return (
    <span className="flex items-center gap-2">
      <span className={`min-w-0 flex-1 truncate text-body ${colour}`}>{line}</span>
      {unread === undefined ? null : <UnreadMark unread={unread} />}
    </span>
  );
}
