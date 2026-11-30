import type { ViewRef } from "@halonicjs/studio-shell";
import { type RefObject, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { listRows } from "./open-slot.ts";

/** What {@link useCloseItem} needs from the Inbox page. */
export interface CloseItemOptions {
  /** This view's own list rows; `null` in the page while the window draws the list beside it. */
  readonly list: RefObject<HTMLElement | null>;
  /** The Needs you heading, which takes focus once nothing is left to go back to. */
  readonly needsYouHeading: RefObject<HTMLHeadingElement | null>;
  /** Whether an item or an agent's card is open. */
  readonly anyOpen: boolean;
  /** Closes the open item and the open agent's card. */
  readonly empty: () => void;
  /** Draws `render`, the list sliding back in where one pane shows at a time. */
  readonly slideBack: (render: () => void) => void;
}

/** How the Inbox page closes what's open, and what the empty pane shows after. */
export interface CloseItem {
  /** Not now and Back to Inbox: focus goes back to the row the item was open from. */
  readonly close: () => void;
  /**
   * Close on a view that took an answered card's place (`inbox.answered-view-close`): the item
   * has left the list, so focus goes to the Needs you heading, and the pane shows `afterClose`.
   */
  readonly closeAnswered: (afterClose: ViewRef | undefined) => void;
  /** The view the empty pane shows in place of the request form, until another item opens. */
  readonly afterClose: ViewRef | undefined;
}

/**
 * Closing the Inbox's open item. With one pane the list is hidden until the item closes, and a
 * hidden element can't take focus, so focus moves after the list is drawn.
 */
export function useCloseItem({
  list,
  needsYouHeading,
  anyOpen,
  empty,
  slideBack,
}: CloseItemOptions): CloseItem {
  const [afterClose, setAfterClose] = useState<ViewRef | undefined>(undefined);
  // Only until another item opens: closing that one leaves the pane as it always is.
  useEffect(() => {
    if (anyOpen) setAfterClose(undefined);
  }, [anyOpen]);
  const close = () => {
    const row = listRows(list.current)?.querySelector<HTMLElement>(
      'tr[aria-current="true"] [role="gridcell"]',
    );
    slideBack(() => flushSync(empty));
    row?.focus();
  };
  const closeAnswered = (view: ViewRef | undefined) => {
    slideBack(() =>
      flushSync(() => {
        empty();
        setAfterClose(view);
      }),
    );
    headingOf(needsYouHeading.current, list.current)?.focus();
  };
  return { close, closeAnswered, afterClose };
}

/** The Needs you heading: this view's own, or the one in the window's list column beside it. */
function headingOf(own: HTMLHeadingElement | null, list: HTMLElement | null): HTMLElement | null {
  if (own !== null) return own;
  return listRows(list)?.querySelector<HTMLElement>(":is(h1, h2, h3, h4)[tabindex]") ?? null;
}
