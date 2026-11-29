/**
 * Where the Inbox keeps what's open: the tab's open item the shell keeps (`PlaceSlotProps`), which
 * the window's list column and the page share, or the view's own while it's drawn without a
 * window's list column to share with, as in the Inbox's own window.
 */
export interface OpenSlot {
  readonly open: string | undefined;
  readonly setOpen: (open: string | undefined) => void;
}

/**
 * One part of the Inbox, while the window draws the list in its list column (`inbox.list-column`):
 * the list there, or the open item in the page. Without it, the whole Inbox.
 */
export type InboxPart = "list" | "pane";

/** One of the Inbox's own items, open by its key. */
export interface OpenedOwn {
  readonly kind: "own";
  readonly key: string;
}

/** An agent's row that is open: its key, and the items it held when opened, oldest first. */
export interface OpenedAgent {
  readonly kind: "agent";
  readonly key: string;
  readonly ids: readonly string[];
}

/** What's open in the Inbox: one of its own items or an agent's row, one at a time. */
export type Opened = OpenedOwn | OpenedAgent;

/** Where the agents' open row is kept, which the list and the open item's pane may share. */
export interface SharedAgentOpen {
  /** The agent's row that is open, or `undefined` while none is. */
  readonly opened: OpenedAgent | undefined;
  /** Opens an agent's row in place of what's open, or closes what's open with `undefined`. */
  readonly setOpened: (opened: Opened | undefined) => void;
}

const none: readonly never[] = [];

/**
 * `value` in a view that draws the list, and `undefined` in the page beside the window's list
 * column: what belongs to the list, such as reading out how a row ended, happens once.
 */
export function inList<Value>(part: InboxPart | undefined, value: Value): Value | undefined {
  return part === "pane" ? undefined : value;
}

/** `value` in a view that draws the open item, and `undefined` in the window's list column. */
export function inPane<Value>(part: InboxPart | undefined, value: Value): Value | undefined {
  return part === "list" ? undefined : value;
}

/** `rows` in a view that draws the list, and none in the page beside the window's list column. */
export function rowsInList<Row>(part: InboxPart | undefined, rows: readonly Row[]): readonly Row[] {
  return part === "pane" ? none : rows;
}

/** `rows` in a view that draws the open item, and none in the window's list column. */
export function rowsInPane<Row>(part: InboxPart | undefined, rows: readonly Row[]): readonly Row[] {
  return part === "list" ? none : rows;
}

/** What's open, as the one string a slot holds; `undefined` for nothing. */
export function writeOpened(opened: Opened | undefined): string | undefined {
  return opened === undefined ? undefined : JSON.stringify(opened);
}

/** What's open, read from a slot's string; `undefined` for nothing, or a string that isn't the Inbox's. */
export function readOpened(open: string | undefined): Opened | undefined {
  if (open === undefined) return undefined;
  let read: unknown;
  try {
    read = JSON.parse(open);
  } catch {
    // Another place's string, or one cut short: nothing of the Inbox's is open.
    return undefined;
  }
  if (typeof read !== "object" || read === null) return undefined;
  const { kind, key, ids } = read as { kind?: unknown; key?: unknown; ids?: unknown };
  if (typeof key !== "string") return undefined;
  if (kind === "own") return { kind, key };
  if (kind !== "agent" || !Array.isArray(ids)) return undefined;
  return { kind, key, ids: ids.filter((id): id is string => typeof id === "string") };
}

/**
 * The list's rows: this view's own (`own`), or, in the page while the window draws the list in its
 * list column, the rows there, so the open item can give a row the focus back.
 */
export function listRows(own: HTMLElement | null): HTMLElement | null {
  return own ?? document.querySelector<HTMLElement>("[data-inbox-rows]");
}

/**
 * The request form's Message that shows: this view's own (`own`), or, in the window's list column,
 * the one in the page beside it. A tab the window keeps drawn but hidden doesn't count.
 */
export function shownMessageField(own: HTMLElement | null): HTMLElement | null {
  if (own !== null) return own;
  const fields = document.querySelectorAll<HTMLElement>("form[data-request-form] textarea");
  return [...fields].find((field) => field.closest("[hidden]") === null) ?? null;
}
