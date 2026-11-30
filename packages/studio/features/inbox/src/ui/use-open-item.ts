import { useEffect, useRef, useState } from "react";
import type { Inbox } from "../inbox.ts";
import type { InboxItem, SetupItem } from "../inbox-items.ts";
import type { InboxViewState } from "../inbox-view-state.ts";
import type { SetupFocus } from "../setup-source.ts";

/** The item open in the Inbox's pane, and how to change it. */
export interface OpenItem {
  /**
   * The open item, kept here rather than looked up in the list: once you answer it, it leaves
   * the list, but its card stays to say what you decided.
   */
  readonly open: InboxItem | null;
  /** What the open setup item was asked to reach, such as its secret field; opening a row by hand asks for nothing. */
  readonly focus: SetupFocus | undefined;
  /** Opens an item by hand, or closes the pane with `null`. */
  readonly openItem: (item: InboxItem | null) => void;
  /** Where the open row was when last seen in the list, so the item that moves into its place is the next one. */
  readonly openAt: { readonly current: number };
}

/** The Inbox's lists an open item may be in: what waits, what's decided and what's done. */
export interface OpenLists {
  readonly items: readonly InboxItem[];
  readonly decided: readonly InboxItem[];
  readonly done: readonly InboxItem[];
}

/** Where the open item's key is kept, which the list and the open item's pane may share. */
export interface SharedOpen {
  /** The key of the Inbox's own item that is open, or `undefined` for none. */
  readonly key: string | undefined;
  /** Opens the item of that key, or closes the Inbox's own item with `undefined`. */
  readonly setKey: (key: string | undefined) => void;
  /**
   * Whether this view shows the open item. It then takes what other pages ask to open, says which
   * item shows and releases a setup item that closes. The list in the window's list column leaves
   * those to the page beside it, so each happens once.
   */
  readonly leads: boolean;
}

/** What an ask to open an item pointed at, with the key of the item it was asked for. */
interface AskedFocus {
  readonly key: string;
  readonly focus: SetupFocus | undefined;
}

/** The item of that key: the one kept since it opened, else the one the lists hold now. */
function itemOf(key: string, kept: InboxItem | null, lists: OpenLists): InboxItem | null {
  if (kept?.key === key) return kept;
  const all = [...lists.items, ...lists.decided, ...lists.done];
  return all.find((item) => item.key === key) ?? null;
}

/**
 * The open item: it follows its setup source's latest step, keeps the last one once the setup is
 * done, and opens what Home's Needs you or another page asked for (`InboxViewState.requestOpen`), now and
 * on each change. Which item is open is kept by its key in `shared`; a view that didn't open it
 * itself, as the page beside the window's list column, finds it in `lists` and keeps it from then.
 */
export function useOpenItem(
  inbox: Inbox,
  view: InboxViewState,
  lists: OpenLists,
  shared: SharedOpen,
): OpenItem {
  const { key, setKey, leads } = shared;
  const { items } = lists;
  const [kept, setKept] = useState<InboxItem | null>(null);
  const [asked, setAsked] = useState<AskedFocus>();
  const focus = asked !== undefined && asked.key === key ? asked.focus : undefined;
  // What an ask pointed at holds for that opening alone: once another key opens, in this view or
  // from the list in the window's list column, opening the item again by hand asks for nothing.
  const lastKey = useRef(key);
  useEffect(() => {
    const changed = lastKey.current !== key;
    lastKey.current = key;
    if (changed && asked !== undefined && asked.key !== key) setAsked(undefined);
  }, [key, asked]);
  const open = key === undefined ? null : itemOf(key, kept, lists);
  useEffect(() => {
    if (open !== kept) setKept(open);
  }, [open, kept]);
  const openIndex = open === null ? -1 : items.findIndex((item) => item.key === open.key);
  const openAt = useRef(-1);
  useEffect(() => {
    if (openIndex !== -1) openAt.current = openIndex;
  }, [openIndex]);
  useEffect(() => {
    if (open?.kind !== "setup") return;
    const latest = items.find((item) => item.key === open.key);
    if (latest !== undefined && latest !== open) setKept(latest);
  }, [items, open]);
  // A fixed item only stays while it is open: the source drops it once it isn't (or the page closes).
  // It runs when the open key changes or the page closes, not when a refresh swaps in a new object.
  const lastSetup = useRef<SetupItem | null>(null);
  // The ref is set in an effect, not during render: React runs every cleanup before the new
  // effects, so moving to another setup item still releases the one you left.
  useEffect(() => {
    if (open?.kind === "setup") lastSetup.current = open;
  });
  const openKey = leads && open?.kind === "setup" ? open.key : undefined;
  useEffect(
    () => () => {
      if (openKey !== undefined && lastSetup.current !== null) {
        inbox.releaseSetup(lastSetup.current);
      }
    },
    [inbox, openKey],
  );
  const shownKey = open?.key;
  useEffect(() => {
    if (leads) view.shownItem.note(shownKey);
  }, [view, shownKey, leads]);
  const latestSetKey = useRef(setKey);
  latestSetKey.current = setKey;
  useEffect(() => {
    if (!leads) return;
    const take = () => {
      const item = view.takeOpenRequest();
      if (item === undefined) return;
      setAsked({ key: item.key, focus: view.takeOpenFocus() });
      setKept(item);
      latestSetKey.current(item.key);
    };
    take();
    return view.subscribe(take);
  }, [view, leads]);
  const openItem = (item: InboxItem | null) => {
    setAsked(undefined);
    setKept(item);
    setKey(item?.key);
  };
  return { open, focus, openItem, openAt };
}
