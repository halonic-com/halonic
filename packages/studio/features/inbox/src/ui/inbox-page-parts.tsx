// The Inbox page's layout parts: the list's title and column, the open item's place, the row that
// opens and is current, and the item the decided card's **Next** opens. Kept apart from
// `InboxView`, which puts them together.

import { framedPanelClass, ListColumnHeader, type ListEmpty } from "@halonicjs/studio-kit";
import type { ReactNode } from "react";
import type { InboxItem } from "../inbox-items.ts";
import type { NextItem } from "./decided-bar.tsx";
import { itemTitle } from "./inbox-row.tsx";
import { nothingWaiting } from "./nothing-open.tsx";
import type { InboxPart } from "./open-slot.ts";
import type { AgentItems } from "./use-agent-items.tsx";

/**
 * The list's empty state (microcopy 10.1): a phone has no pane beside the list, so it says the
 * title and description in full; elsewhere, and over an `afterClose` view, which says its own
 * line under the list, only the short line.
 */
export function listEmptyOf(phone: boolean, afterClose: boolean): ListEmpty {
  if (phone && !afterClose) {
    return { title: nothingWaiting.title, description: nothingWaiting.description };
  }
  return { title: "Nothing is waiting for you.", plain: true };
}

/** The props of {@link ListHeader}. */
interface ListHeaderProps {
  /** Under a phone's top bar, which says "Inbox": the title is for screen readers only. */
  readonly titleHidden: boolean;
  /** One pane at a time (a phone or a narrow window): **New request** is a row under the title. */
  readonly onePane: boolean;
  readonly newRequest: ReactNode;
  /** In the window's list column the title is an `h2`: the page beside it has the `h1`. */
  readonly apart?: boolean;
}

/**
 * The list's title with **New request** (`inbox.list-header`): the kit's list column header, the
 * same bar as over the Runs list (HAL-22137), with **New request** at its end on a desktop and a
 * full-width row under it with one pane at a time. A phone's top bar says "Inbox", so there the
 * title is for screen readers only; the served page's own window has no top bar, so it shows there.
 */
export function ListHeader({ titleHidden, onePane, newRequest, apart = false }: ListHeaderProps) {
  const Title = apart ? "h2" : "h1";
  return (
    <>
      {titleHidden ? (
        <header className="sr-only">
          <Title>Inbox</Title>
        </header>
      ) : (
        <ListColumnHeader
          title="Inbox"
          headingLevel={apart ? 2 : 1}
          actions={onePane ? undefined : newRequest}
        />
      )}
      {onePane ? newRequest : null}
    </>
  );
}

/** The props of {@link InboxPanes}. */
interface InboxPanesProps {
  readonly framed: boolean;
  /** The served page's own window on a phone: no frame, so no gap between the panes. */
  readonly edgeToEdge: boolean;
  /** The one part to draw, while the window draws the list in its list column; else both panes. */
  readonly part: InboxPart | undefined;
  readonly list: ReactNode;
  /** A phone's request sheet, between the panes. */
  readonly sheet: ReactNode;
  readonly item: ReactNode;
}

/**
 * The Inbox's two panes. In its own window (`framed`) they are the kit's framed sidebar, as
 * Studio's (`inbox.framed-sidebar`): the list on the window's frame and the item on a framed panel
 * 8px beside it, and the page is the window's `main`, since the window draws no panel; the served
 * page's own window has no frame on a phone (`edgeToEdge`), so the panes run edge to edge. In Studio's
 * window, whose framed panel the page already sits on, the two panes sit side by side with the
 * list's line between them.
 *
 * While the window draws the list in its list column (`inbox.list-column`), the `list` part is the
 * list alone, and the `pane` part is the item with the page's one `h1`, which only screen readers
 * read, in the list's place: the item keeps its place among the panes, so it stays drawn when the
 * window crosses 900px.
 */
export function InboxPanes({ framed, edgeToEdge, part, list, sheet, item }: InboxPanesProps) {
  if (part === "list") return list;
  const first = part === "pane" ? <h1 className="sr-only">Inbox</h1> : list;
  if (!framed) {
    return (
      <div className="flex h-full min-h-0 w-full">
        {first}
        {sheet}
        {item}
      </div>
    );
  }
  return (
    <main
      data-sidebar-frame=""
      className={`flex h-full min-h-0 w-full ${edgeToEdge ? "" : "gap-2"}`}
    >
      {first}
      {sheet}
      {item}
    </main>
  );
}

/** How the Inbox draws in its window, from {@link frameLookOf}. */
export interface FrameLook {
  /** The list on the window's frame and the item on a framed panel beside it. */
  readonly ownFrame: boolean;
  /** The served page's own window on a phone: no frame, on one ground, as the phone's Inbox. */
  readonly edgeToEdge: boolean;
  /** A phone's top bar names the Inbox, so the list's title is for screen readers only. */
  readonly titleHidden: boolean;
}

/**
 * How the Inbox draws: in its own window (`framed`) on the frame, except in the served page's own
 * window on a phone, which runs edge to edge on one ground as the phone's Inbox does and, with no
 * top bar, keeps the list's visible title (`shell.phone-shortcut`). The desktop app's own window
 * keeps its frame at every width (`inbox.framed-sidebar`).
 */
export function frameLookOf(framed: boolean, served: boolean, phone: boolean): FrameLook {
  const edgeToEdge = framed && served && phone;
  return { ownFrame: framed && !edgeToEdge, edgeToEdge, titleHidden: phone && !edgeToEdge };
}

/** The list column's size beside the open item: 34 % of the page, at most 380 px. */
const listColumnClass = "flex w-[34%] max-w-95 shrink-0";

/**
 * The list's column: 34 % of the page, at most 380 px, beside the card, as the new design's list
 * column (`inbox.list-column`), else (one pane at a time) the whole page, and gone while an item
 * is open. On the window's frame (`framed`) it has no line of its own.
 */
export function listPaneClass(onePane: boolean, itemOpen: boolean, framed = false): string {
  if (!onePane)
    return framed
      ? `${listColumnClass} flex-col`
      : `${listColumnClass} flex-col border-e border-border`;
  return `${itemOpen ? "hidden" : "flex"} w-full flex-col`;
}

/**
 * The list's classes: in the window's list column (`shell.rail-frame`) the width the window's
 * column sets, its rows scrolling on their own; else the page's own column ({@link listPaneClass}).
 */
export function listClassOf(
  part: InboxPart | undefined,
  onePane: boolean,
  itemOpen: boolean,
  framed: boolean,
): string {
  if (part === "list") return "flex min-h-0 flex-1 flex-col";
  return listPaneClass(onePane, itemOpen, framed);
}

/**
 * The list's scrolling rows. On the window's frame they end 8px from the framed panel. They are
 * `relative` so a row's absolute parts (its `sr-only` "new", **Mark as read**, the avatar's dot)
 * are placed in them and clipped with them, never against the window, which would then scroll
 * (HAL-22735).
 */
export function listScrollClass(framed: boolean): string {
  return framed
    ? "relative min-h-0 flex-1 overflow-y-auto ps-2 pb-4"
    : "relative min-h-0 flex-1 overflow-y-auto px-2 pb-4";
}

/**
 * The open item's column, its header over its card: beside the list, else (one pane at a time)
 * the whole page while an item or an agent's card is open, and gone while none is. In the Inbox's
 * own window (`framed`) it is the kit's framed panel.
 */
export function itemPaneClass(onePane: boolean, itemOpen: boolean, framed = false): string {
  const shown = `${onePane && !itemOpen ? "hidden" : "flex"} min-w-0 flex-1 flex-col overflow-y-auto`;
  return framed ? `${shown} ${framedPanelClass()}` : shown;
}

/** A row that waits, in list order, with how many items it holds (an agents' bundle holds several). */
export interface WaitingRow {
  readonly key: string;
  readonly items: number;
}

/** How many items wait for you: the heading's count and the "of 6" in the open item's place. */
export function needsYouCount(order: readonly WaitingRow[]): number {
  return order.reduce((sum, row) => sum + row.items, 0);
}

/**
 * Where the open row is among what waits, "2 of 6", counted as the heading counts: every item,
 * agents' cards included (`inbox.one-count`). `null` for a row that doesn't wait, such as a
 * decided or done item. A bundle reads as the place of its first item.
 */
export function placeOf(key: string | undefined, order: readonly WaitingRow[]): string | null {
  const index = order.findIndex((row) => row.key === key);
  if (index === -1) return null;
  return `${needsYouCount(order.slice(0, index)) + 1} of ${needsYouCount(order)}`;
}

/**
 * The next item for the decided card's **Next**: the one after the open one, else the first. Once
 * the open item has left the list, the one after it is the item now at `openAt`, where it was.
 */
export function nextItem(
  items: readonly InboxItem[],
  open: InboxItem,
  openAt: number,
  setOpen: (item: InboxItem) => void,
): NextItem | null {
  const others = items.filter((item) => item.key !== open.key);
  const index = items.findIndex((item) => item.key === open.key);
  const after = index === -1 ? items[openAt] : items[index + 1];
  const next = after ?? others[0];
  if (next === undefined) return null;
  return {
    title: itemTitle(next),
    left: others.length,
    open: () => setOpen(next),
  };
}

/** Opens a row's item: an agent's in its own card, else the Inbox's own item of that key. */
export function openRow(
  key: string,
  agent: AgentItems,
  listed: readonly InboxItem[],
  openItem: (item: InboxItem | null) => void,
): void {
  // One thing is open at a time, so an agent's row that opens takes the place of the Inbox's own.
  if (agent.open(key)) return;
  openItem(listed.find((item) => item.key === key) ?? null);
}

/** The List's current row, when one is open. */
export function currentRow(key: string | undefined): { current?: string } {
  return key === undefined ? {} : { current: key };
}

/** The Library's command that opens New connector; the Inbox can't import the Library, so it runs it by id. */
const newConnectorCommand = "library.new-connector";
const openBudgetCommand = "workspace.open-budget";

/**
 * **New connector** and **Change budget**, which run other features' commands by id, or neither
 * where the window can't run commands.
 */
export function commandButtons(runCommand: ((commandId: string) => boolean) | undefined) {
  if (runCommand === undefined) return {};
  return {
    openNewConnector: () => runCommand(newConnectorCommand),
    openBudget: () => runCommand(openBudgetCommand),
  };
}
