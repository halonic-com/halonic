import { useNarrow } from "@halonicjs/studio-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Inbox } from "../inbox.ts";
import { InboxViewState } from "../inbox-view-state.ts";
import {
  type InboxPart,
  type Opened,
  type OpenSlot,
  readOpened,
  type SharedAgentOpen,
  writeOpened,
} from "./open-slot.ts";
import { type OpenItem, type OpenLists, useOpenItem } from "./use-open-item.ts";

/**
 * What's open in the Inbox and how to change it, kept in `slot` when the window keeps it for the
 * tab, so the list in the window's list column and the page agree and what's open stays when the
 * window crosses 900px (`shell.rail-frame`). Without a slot, the view keeps it itself.
 */
export function useOpened(
  slot: OpenSlot | undefined,
): readonly [Opened | undefined, (opened: Opened | undefined) => void] {
  const [own, setOwn] = useState<string>();
  const open = slot === undefined ? own : slot.open;
  const setOpen = slot === undefined ? setOwn : slot.setOpen;
  // One object for each string, so an effect that follows what's open runs when it changes.
  const opened = useMemo(() => readOpened(open), [open]);
  return [opened, (next) => setOpen(writeOpened(next))];
}

/**
 * Nothing is open when the Inbox's page opens (`inbox.page`), though the window keeps what's open
 * for the tab: the view that shows the open item empties the slot as it leaves, so no view draws
 * the item of the last visit, which would mark it read and take its held note unseen. The page
 * stays mounted when the window crosses 900px, so what's open stays then.
 */
function useEmptiesOnLeave(slot: OpenSlot | undefined, part: InboxPart | undefined): void {
  const latest = useRef(slot);
  latest.current = slot;
  const shown = useRef(false);
  const leads = part !== "list";
  useEffect(() => {
    if (!leads) return;
    shown.current = true;
    return () => {
      shown.current = false;
      // React's StrictMode unmounts a new view and mounts it again at once; only a view that is
      // still gone after that has left.
      queueMicrotask(() => {
        if (!shown.current) latest.current?.setOpen(undefined);
      });
    };
  }, [leads]);
}

/** What's open in the Inbox: one of its own items or an agent's row, one at a time. */
export interface InboxOpen {
  /** The Inbox's own open item. */
  readonly own: OpenItem;
  /** The agents' open row, for `useAgentItems`. */
  readonly agent: SharedAgentOpen;
  /** The page's asks and notes: the workspace's, or the page's own when it was given none. */
  readonly view: InboxViewState;
}

/**
 * What's open in the Inbox, kept in `slot` (see {@link useOpened}). An item of the Inbox's own that
 * opens, by hand or on request, takes the pane from an agent's row, and the other way round.
 */
export function useInboxOpen(
  inbox: Inbox,
  givenView: InboxViewState | undefined,
  lists: OpenLists,
  slot: OpenSlot | undefined,
  part: InboxPart | undefined,
): InboxOpen {
  // A test that draws the page alone gives no view state: the page keeps its own.
  const [ownView] = useState(() => new InboxViewState(inbox));
  const view = givenView ?? ownView;
  const [opened, setOpened] = useOpened(slot);
  useEmptiesOnLeave(slot, part);
  const own = useOpenItem(inbox, view, lists, {
    key: opened?.kind === "own" ? opened.key : undefined,
    // Closing the Inbox's own item leaves an agent's row open: it isn't the one that closes.
    setKey: (key) => {
      if (key !== undefined) setOpened({ kind: "own", key });
      else if (opened?.kind === "own") setOpened(undefined);
    },
    leads: part !== "list",
  });
  return {
    own,
    agent: { opened: opened?.kind === "agent" ? opened : undefined, setOpened },
    view,
  };
}

/**
 * Whether the Inbox shows one pane at a time, the list or the open item: on a phone or in a narrow
 * window (HAL-17822). A part is drawn only beside the other, in a wide window.
 */
export function useOnePane(part: InboxPart | undefined, phone: boolean): boolean {
  const narrow = useNarrow();
  return part === undefined && (narrow || phone);
}

/**
 * A list that opens over a failed load checks again at once, so it doesn't say the last poll's
 * failure until the next one (HAL-13801 SO4). The page beside the window's list column leaves it
 * to the list.
 */
export function useCheckAgain(inbox: Inbox, part: InboxPart | undefined): void {
  useEffect(() => {
    if (part !== "pane" && inbox.state.error !== undefined) void inbox.refresh();
  }, [inbox, part]);
}
