import { useEffect, useRef } from "react";
import { type RenameAsks, windowRenameAsks } from "../rename-request.ts";

/** What {@link useRenameAsks} needs from the tree's view. */
export interface RenameAskParts {
  /** Code's list column only: its page's own asks, which its pane's file makes. */
  readonly pageAsks: RenameAsks | undefined;
  /** Whether the tree is listed and on screen, not in a tab behind. */
  readonly inView: () => boolean;
  /** Whether the tree is listed; the window's asks wait until it is. */
  readonly listed: boolean;
  /** Shows the file's row with its name field. */
  readonly startRename: (path: string) => void;
  /** Code's list column only: shows the file in the content pane beside it. */
  readonly openBeside: ((path: string) => void) | undefined;
}

/**
 * Takes the rename asks meant for this tree (`files.code-page`): its page's own, always, and the
 * window's, a file tab's Rename, only while the tree is listed and on screen, so a Code page in a
 * tab behind leaves them to the one the person sees. A file tab's ask also shows the file beside
 * Code's list column, so the person still sees the file they rename.
 */
export function useRenameAsks({
  pageAsks,
  inView,
  listed,
  startRename,
  openBeside,
}: RenameAskParts): void {
  // Read when an ask comes, so a new callback doesn't take the asks again.
  const latest = useRef({ startRename, openBeside });
  latest.current = { startRename, openBeside };
  useEffect(() => {
    const takeOwn = () => {
      const path = pageAsks?.take();
      if (path !== undefined) latest.current.startRename(path);
    };
    const takeWindow = () => {
      if (!listed || !inView()) return;
      const path = windowRenameAsks.take();
      if (path === undefined) return;
      latest.current.openBeside?.(path);
      latest.current.startRename(path);
    };
    takeOwn();
    takeWindow();
    const stopOwn = pageAsks?.subscribe(takeOwn);
    const stopWindow = windowRenameAsks.subscribe(takeWindow);
    return () => {
      stopOwn?.();
      stopWindow();
    };
  }, [pageAsks, listed, inView]);
}
