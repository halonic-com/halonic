import {
  Button,
  ContextMenu,
  type ContextMenuTarget,
  InsetListHeading,
  List,
  type ListRow,
  type MenuEntry,
} from "@halonicjs/studio-kit";
import { focusFellToPage, type ItemRef } from "@halonicjs/studio-shell";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { ChangeItem } from "../change-items.ts";
import { groupIntoItems, isOpenable } from "../change-items.ts";
import type { ChangedFile, ChangesList } from "../changes-list.ts";
import { discardWords, itemWords, mergeWords, versionWords } from "../changes-words.ts";
import { ItemIcon } from "./item-icon.tsx";
import { UndoPartialCallout } from "./undo-partial-callout.tsx";
import { UndoWithoutCopyDialog } from "./undo-without-copy-dialog.tsx";
import type { ReturnFocus } from "./use-open-item.ts";
import { useUndoItem } from "./use-undo-item.ts";

/** The most rows the list draws; the rest are counted under it, and the developer view lists them all. */
export const ROW_LIMIT = 200;

/** Props for {@link ChangeList}. */
export interface ChangeListProps {
  readonly list: ChangesList;
  /** The items to show, in the order {@link orderItems} gives. */
  readonly items: readonly ChangeItem[];
  /** Opens the item's What changed page. */
  readonly onOpen: (id: string) => void;
  /** Opens the item itself, from the row's ⋮; without it the ⋮ has no Open entry. */
  readonly openItem?: ((item: ItemRef) => void) | undefined;
  /**
   * Opens the item itself in a new tab, on a row's Ctrl-click, Cmd-click or middle click
   * (`source-control.change-list-new-tab`) and on Ctrl Enter or ⌘ Enter on the focused row
   * (`source-control.change-list-new-tab-key`); without it those do nothing.
   */
  readonly openItemInNewTab?: ((item: ItemRef) => void) | undefined;
  /** The item open in the content pane beside the list, marked as the current row. */
  readonly current?: string | undefined;
  /**
   * Whether the list sits beside the desktop's content pane: then `returnFocus` moves focus only if
   * it fell to the page with what the pane showed, never from where the person put it.
   */
  readonly besidePane?: boolean;
  /**
   * Where focus goes when the list comes back from a page, or when the item open beside it is
   * gone; `undefined` leaves it alone.
   */
  readonly returnFocus?: ReturnFocus | undefined;
  /** Called once focus is placed from `returnFocus`, so the caller can forget it. */
  readonly onFocusPlaced?: (() => void) | undefined;
  /** On a phone Create version is a full-width touch button under the heading and count (2.12). */
  readonly phone?: boolean;
  /** The most rows to draw; a test gives a small number to prove the rule without drawing {@link ROW_LIMIT} rows. */
  readonly rowLimit?: number;
}

/** Whether a kind places the entry; otherwise it is one of the "Other files". */
const isItem = (item: ChangeItem) => item.kind !== undefined;

/**
 * What a list of rows needs to say about each item: its icon, name, and kind with one sentence, and
 * its ⋮. The kind and sentence take up to two lines, so a narrow list column cuts less of them
 * (HAL-21625); the name stays on one.
 */
function rowOf(item: ChangeItem, openMore: (id: string) => MoreHandler): ListRow {
  const meta =
    item.kind === undefined
      ? item.sentence
      : itemWords.kindAndSentence(itemWords.kind[item.kind], item.sentence);
  return {
    id: item.id,
    title: item.name,
    meta,
    icon: <ItemIcon kind={item.kind} />,
    wrapMeta: true,
    more: { label: itemWords.moreActionsFor(item.name), onClick: openMore(item.id) },
  };
}

/** What the list's ⋮ button gives: the element the menu opens below. */
type MoreHandler = (event: { readonly currentTarget: HTMLElement }) => void;

/** The order the rows are drawn in: items, then the files no kind places. */
export function orderItems(files: readonly ChangedFile[]): ChangeItem[] {
  const grouped = groupIntoItems(files);
  return [...grouped.filter(isItem), ...grouped.filter((item) => !isItem(item))];
}

/**
 * What changed, one row for each item (checklist part 2, 2.2), under "Since your last version" with
 * its count and Create version; files no kind places are under "Other files". The rows are the
 * kit List: one Tab stop, ↑ ↓ move, Enter opens the item's What changed: a page of its own, or the
 * desktop's content pane beside the list. When the list comes back from that page, focus goes to
 * the row it was opened from, or the one that took its place; beside the pane, focus goes to that
 * row when the open item goes, but only if it fell to the page with it.
 */
export function ChangeList({
  list,
  items,
  onOpen,
  openItem,
  openItemInNewTab,
  current,
  besidePane = false,
  returnFocus,
  onFocusPlaced,
  phone = false,
  rowLimit = ROW_LIMIT,
}: ChangeListProps) {
  const waitingId = useId();
  const waiting = list.merging;
  const region = useRef<HTMLElement>(null);
  const focusPlaced = useRef(onFocusPlaced);
  focusPlaced.current = onFocusPlaced;
  const latestItems = useRef(items);
  latestItems.current = items;
  const besidePaneRef = useRef(besidePane);
  besidePaneRef.current = besidePane;
  const target = useRef(returnFocus);
  target.current = returnFocus;
  // Each target once, by what it names, as a caller may pass an equal one on every draw: on the
  // list's first draw after a page, or while the list stays beside the content pane.
  const targetKey = returnFocus === undefined ? "" : `${returnFocus.id}:${returnFocus.index}`;
  useEffect(() => {
    const returnTo = target.current;
    if (targetKey === "" || returnTo === undefined) return;
    const next =
      latestItems.current.find((item) => item.id === returnTo.id) ??
      latestItems.current[returnTo.index];
    if (!besidePaneRef.current || focusFellToPage()) focusRowOrHeading(region.current, next);
    focusPlaced.current?.();
  }, [targetKey]);

  const [menu, setMenu] = useState<{ readonly id: string; readonly target: ContextMenuTarget }>();
  const undoing = useUndoItem(list);
  const openMore =
    (id: string): MoreHandler =>
    (event) =>
      setMenu({ id, target: { element: event.currentTarget } });
  const menuItem = items.find((item) => item.id === menu?.id);
  // Only an item with a page of its own has something to open in a tab; What changed has no tab.
  const openInNewTab = (id: string) => {
    const item = items.find((each) => each.id === id);
    if (item !== undefined && isOpenable(item)) openItemInNewTab?.(itemRefOf(item));
  };

  const shown = items.slice(0, rowLimit);
  const itemRows = shown.filter(isItem).map((item) => rowOf(item, openMore));
  const otherRows = shown.filter((item) => !isItem(item)).map((item) => rowOf(item, openMore));
  const hidden = items.length - shown.length;
  // The count is a chip at the end of the heading's line, or under it in a narrow column, and a
  // long name wraps (HAL-20958, HAL-21396).
  const sinceHeading = {
    name: versionWords.sinceLastVersion,
    detail: countChip(items.length),
    layout: "end",
  } as const;
  return (
    <section
      aria-label={versionWords.sinceLastVersion}
      ref={region}
      className="flex flex-col gap-3"
    >
      {phone ? (
        <Button
          variant="secondary"
          size="touch"
          block
          unavailable={waiting ? { reason: waitingId } : undefined}
          onClick={() => list.startVersion()}
        >
          {versionWords.createVersion}
        </Button>
      ) : (
        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            unavailable={waiting ? { reason: waitingId } : undefined}
            onClick={() => list.startVersion()}
          >
            {versionWords.createVersion}
          </Button>
        </div>
      )}
      {waiting ? (
        <span id={waitingId} className="text-small text-fg-muted">
          {mergeWords.finishFirst}
        </span>
      ) : null}
      {/* The List drops a group with no rows, heading and count with it; with only Other files changed, this heading stands in, at the plain rows' 12px inset (HAL-21397). */}
      {itemRows.length === 0 ? (
        <InsetListHeading {...sinceHeading} headingLevel={2} inset="plain" />
      ) : null}
      <List
        label={versionWords.sinceLastVersion}
        groupHeadingLevel={2}
        groups={[
          {
            id: "items",
            heading: sinceHeading,
            rows: itemRows,
          },
          // Other files is a group inside Since your last version, so a level below it (a11y C3).
          {
            id: "other",
            heading: { name: itemWords.otherFiles, headingLevel: 3 },
            rows: otherRows,
          },
        ]}
        onOpen={onOpen}
        onOpenInNewTab={openInNewTab}
        plain
        {...(current === undefined ? {} : { current })}
      />
      <UndoPartialCallout undoing={undoing} />
      {hidden > 0 ? <p className="text-small text-fg-muted">{itemWords.andMore(hidden)}</p> : null}
      <ContextMenu
        label={menuItem === undefined ? versionWords.sinceLastVersion : menuItem.name}
        entries={
          menuItem === undefined ? [] : menuEntries(menuItem, openItem, undoing.undo, waiting)
        }
        target={menu?.target}
        onClose={() => setMenu(undefined)}
      />
      <UndoWithoutCopyDialog undoing={undoing} />
    </section>
  );
}

/**
 * An item's ⋮: Open it (an agent, a workflow or a routine), a divider, then Undo these changes. Neither
 * is in `danger`: the undo keeps a copy and offers Undo.
 */
function menuEntries(
  item: ChangeItem,
  openItem: ((item: ItemRef) => void) | undefined,
  undo: (item: ChangeItem) => Promise<void>,
  waiting: boolean,
): MenuEntry[] {
  const open: MenuEntry[] =
    openItem !== undefined && isOpenable(item)
      ? [
          {
            id: "open",
            label: itemWords.openNamed(item.name),
            onSelect: () => openItem(itemRefOf(item)),
          },
          "divider",
        ]
      : [];
  return [
    ...open,
    {
      id: "undo",
      label: discardWords.undoTheseChanges,
      unavailable: waiting ? { reason: mergeWords.finishFirst } : undefined,
      onSelect: () => void undo(item),
    },
  ];
}

/** The item a row is about, as the window opens it. */
function itemRefOf(item: ChangeItem): ItemRef {
  return { kind: item.kind ?? "", hub: item.hub, id: item.itemId };
}

/** The count beside the heading, with its word so a screen reader says what it counts. */
function countChip(count: number): ReactNode {
  return (
    <span className="text-small rounded-full border border-border px-2 normal-case text-fg-muted">
      {versionWords.itemCount(count)}
    </span>
  );
}

/** Puts focus on `next`'s row, or on the list's first heading when there is no next row. */
function focusRowOrHeading(region: HTMLElement | null, next: ChangeItem | undefined): void {
  const row =
    next === undefined
      ? null
      : region?.querySelector<HTMLElement>(
          `[data-row-id="${CSS.escape(next.id)}"] [role="gridcell"]`,
        );
  if (row) {
    row.focus();
    return;
  }
  const heading = region?.querySelector<HTMLElement>("h2");
  if (heading === null || heading === undefined) return;
  // A heading is not focusable by itself; this one only takes focus from code.
  heading.tabIndex = -1;
  heading.focus();
}
