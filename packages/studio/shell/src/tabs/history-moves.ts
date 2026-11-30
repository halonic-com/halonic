import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { TabNavigation } from "./tab-navigation.ts";
import type { TabSet } from "./tab-set.ts";

/** Back and Forward through the active tab's history, as {@link useHistoryMoves} gives them. */
export interface HistoryMoves {
  /** Goes one place back; when it went, focus moves to the new page's `h1`. */
  readonly back: () => Promise<void>;
  /** Goes one place forward; when it went, focus moves to the new page's `h1`. */
  readonly forward: () => Promise<void>;
}

/**
 * Back and Forward for the active tab that take focus to the page they reach (UX checklist 1.12,
 * a11y A3): after the move the old page is gone, so focus goes to the new page's `h1`, and a
 * screen reader reads where the user is now. With nowhere to go nothing moves and focus stays.
 * The title bar's buttons use it, and so do Alt ← and Alt → (3c), so both move focus the same way.
 * Each move runs the `nav.back` or `nav.forward` command (`shell.tab-routes`).
 */
export function useHistoryMoves(tabs: TabSet, navigation: TabNavigation): HistoryMoves {
  const focusNewPage = usePageHeadingFocus();
  const move = useCallback(
    async (command: "nav.back" | "nav.forward") => {
      const before = tabs.active.navigation;
      try {
        await navigation.commands.execute(command);
      } catch (error) {
        // Only a workspace whose commands are gone gets here; the click must not fail silently.
        console.error(`The ${command} command failed.`, error);
        return;
      }
      if (tabs.active.navigation !== before) {
        focusNewPage();
      }
    },
    [tabs, navigation, focusNewPage],
  );
  const back = useCallback(() => move("nav.back"), [move]);
  const forward = useCallback(() => move("nav.forward"), [move]);
  return { back, forward };
}

/**
 * Gives a function that moves focus to the page's `h1` once the page the user just went to is
 * drawn (a11y A3): call it right after changing the tabs, and the focus follows the next commit.
 * Focus moved from code after a key shows the ring, and after a click it doesn't.
 */
export function usePageHeadingFocus(): () => void {
  // Counts the requests, so the effect runs after the commit that shows the new page.
  const [requests, setRequests] = useState(0);
  useLayoutEffect(() => {
    if (requests > 0) {
      focusPageHeading();
    }
  }, [requests]);
  return useCallback(() => setRequests((count) => count + 1), []);
}

/**
 * As {@link usePageHeadingFocus}, for a page opened from a modal dialog that closes in the same
 * commit, as Ctrl K's palette does when it opens a place here (a11y check S1). The dialog gives
 * focus back to its opener once it's gone (`useModal`, in a passive effect), so this focus waits
 * for the passive effects too: React runs the dialog's cleanup first, and the heading wins.
 */
export function usePageHeadingFocusAfterDialog(): () => void {
  const [requests, setRequests] = useState(0);
  useEffect(() => {
    if (requests > 0) {
      focusPageHeading();
    }
  }, [requests]);
  return useCallback(() => setRequests((count) => count + 1), []);
}

/**
 * The attribute that marks the title of a state shown in place of a page, such as "Couldn't load
 * this page": a page that has no `h1` because its code couldn't load or it stopped working takes
 * focus on that title instead (a11y 1.4).
 */
export const pageStandInTitle = "data-page-stand-in-title";

/**
 * Moves focus to the page's `h1`, the first one in `main` that is shown: the pages of other tabs
 * stay mounted but hidden (`TabPages`), and their headings don't count. A heading isn't focusable
 * by itself, so it gets `tabindex="-1"` when it has none: focusable from code, never a Tab stop.
 * A page that shows a state in its place, with no `h1`, takes focus on the state's title
 * ({@link pageStandInTitle}), so a screen reader reads that the page couldn't open.
 *
 * A page whose view is still loading has no `h1` yet (a place's view is imported when a tab first
 * shows it), so the focus waits for it and moves when the view draws its `h1`. It stops waiting
 * when the focus moves somewhere else first, or when the next call asks for another page.
 */
export function focusPageHeading(root: ParentNode = document): void {
  stopWaiting?.();
  stopWaiting = undefined;
  const heading = shownPageHeading(root);
  if (heading !== undefined) {
    focusHeading(heading);
    return;
  }
  const focusBefore = document.activeElement;
  const watched = root instanceof Document ? (root.querySelector("main") ?? root.body) : root;
  const observer = new MutationObserver(() => {
    const active = document.activeElement;
    if (active !== focusBefore && active !== document.body && active !== null) {
      stop();
      return;
    }
    const drawn = shownPageHeading(root);
    if (drawn !== undefined) {
      stop();
      focusHeading(drawn);
    }
  });
  const stop = () => {
    observer.disconnect();
    if (stopWaiting === stop) {
      stopWaiting = undefined;
    }
  };
  observer.observe(watched, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  stopWaiting = stop;
}

/**
 * The shown page's `h1` (or its can't-load title), ready to take focus from code (`tabindex="-1"`),
 * or `null` while the page has none: for a dialog to give focus back to when what opened it is gone.
 */
export function pageHeading(root: ParentNode = document): HTMLElement | null {
  const heading = shownPageHeading(root);
  if (heading === undefined) return null;
  if (!heading.hasAttribute("tabindex")) {
    heading.tabIndex = -1;
  }
  return heading;
}

/** Stops the focus that waits for a page's `h1` still loading; one page waits at a time. */
let stopWaiting: (() => void) | undefined;

function shownPageHeading(root: ParentNode): HTMLElement | undefined {
  return shown(root, "main h1") ?? shown(root, `main [${pageStandInTitle}]`);
}

function shown(root: ParentNode, selector: string): HTMLElement | undefined {
  const candidates = root.querySelectorAll<HTMLElement>(selector);
  return [...candidates].find((candidate) => candidate.closest("[hidden]") === null);
}

function focusHeading(heading: HTMLElement): void {
  if (!heading.hasAttribute("tabindex")) {
    heading.tabIndex = -1;
  }
  // The page keeps its own scroll (a list put back after Back); focus must not scroll it to the top.
  heading.focus({ preventScroll: true });
}
