import type { ViewRef } from "@halonicjs/studio-shell";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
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
  /** How many rows wait in Needs you, the Inbox's own and agents' cards. */
  readonly waiting: number;
  /** Closes the open item and the open agent's card. */
  readonly empty: () => void;
  /** Draws `render`, the list sliding back in where one pane shows at a time. */
  readonly slideBack: (render: () => void) => void;
}

/** How the Inbox page closes what's open, and what the empty pane shows after. */
export interface CloseItem {
  /**
   * Not now and Back to Inbox: focus goes back to the row the item was open from, or to the Needs
   * you heading when the item has no row left, as after its answer.
   */
  readonly close: () => void;
  /**
   * Close on a view that took an answered card's place (`inbox.answered-view-close`): the item
   * has left the list, so focus goes to the Needs you heading, and the pane shows `afterClose`.
   */
  readonly closeAnswered: (afterClose: ViewRef | undefined) => void;
  /**
   * The view the empty pane shows in place of the request form, until something waits, another
   * item opens or the form is asked for.
   */
  readonly afterClose: ViewRef | undefined;
  /** For the element around `afterClose`: notes whether focus was inside it when it went. */
  readonly afterCloseRoot: (node: HTMLElement | null) => (() => void) | undefined;
  /** Drops `afterClose`, as **New request** does: the form takes the pane back. */
  readonly dropAfterClose: () => void;
}

/**
 * Closing the Inbox's open item. With one pane the list is hidden until the item closes, and a
 * hidden element can't take focus, so focus moves after the list is drawn.
 */
export function useCloseItem({
  list,
  needsYouHeading,
  anyOpen,
  waiting,
  empty,
  slideBack,
}: CloseItemOptions): CloseItem {
  const [afterClose, setAfterClose] = useState<ViewRef | undefined>(undefined);
  // "Empty Inbox after the first win" (first-run-flow section 6): once something waits or another
  // item opens, it's gone for good, so the pane never swaps the form for it under your cursor.
  const gone = anyOpen || waiting > 0;
  useEffect(() => {
    if (gone && afterClose !== undefined) setAfterClose(undefined);
  }, [gone, afterClose]);
  const shown = gone ? undefined : afterClose;
  // Detaching runs before the view leaves the page, while focus is still where it was.
  const focusWasInView = useRef(false);
  const afterCloseRoot = useCallback((node: HTMLElement | null) => {
    if (node === null) return undefined;
    return () => {
      focusWasInView.current = node.contains(node.ownerDocument.activeElement);
    };
  }, []);
  // A card that arrives takes the view's place: focus on its button would drop to the page body.
  useEffect(() => {
    if (shown !== undefined || !focusWasInView.current) return;
    focusWasInView.current = false;
    if (!anyOpen) headingOf(needsYouHeading.current, list.current)?.focus();
  }, [shown, anyOpen, needsYouHeading, list]);
  const close = () => {
    const row = listRows(list.current)?.querySelector<HTMLElement>(
      'tr[aria-current="true"] [role="gridcell"]',
    );
    slideBack(() => flushSync(empty));
    // An answered item has left the list, and a hidden heading can't take focus before the render.
    (row ?? headingOf(needsYouHeading.current, list.current))?.focus();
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
  return {
    close,
    closeAnswered,
    afterClose: shown,
    afterCloseRoot,
    dropAfterClose: () => setAfterClose(undefined),
  };
}

/** The Needs you heading: this view's own, or the one in the window's list column beside it. */
function headingOf(own: HTMLHeadingElement | null, list: HTMLElement | null): HTMLElement | null {
  if (own !== null) return own;
  return listRows(list)?.querySelector<HTMLElement>(":is(h1, h2, h3, h4)[tabindex]") ?? null;
}
