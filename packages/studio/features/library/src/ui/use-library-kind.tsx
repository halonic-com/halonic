import type { LibraryItemKind } from "@halonicjs/app";
import type { PlaceSlotProps } from "@halonicjs/studio-shell";
import { useCallback, useLayoutEffect } from "react";
import type { LibraryTabMemory } from "../library-tab-memory.ts";
import { libraryKinds } from "../library-words.ts";

/**
 * Where the Library keeps the kind a tab shows: the tab's open item, which the window keeps, so
 * the list in the window's list column and the page beside it name the same kind
 * (`library.list-column`).
 */
export type KindSlot = Pick<PlaceSlotProps, "open" | "setOpen">;

/**
 * The kind the tab shows: the one its open item names, else the one the workspace was last on,
 * else Skills.
 */
export function shownKind(open: string | undefined, memory: LibraryTabMemory): LibraryItemKind {
  return libraryKinds.find((kind) => kind === open) ?? memory.get() ?? "skill";
}

/**
 * Names the kind in a tab that names none yet: the one it opens on, so a kind picked in another tab
 * later doesn't change what this one's page says. Only the Library's page does it. The list in the
 * window's list column also shows beside Agents, Workflows and Routines
 * (`shell.list-column-sections`), where naming a kind would open the Library's page over them.
 */
export function useNamedKind(
  { open, setOpen }: KindSlot,
  memory: LibraryTabMemory,
  /** Off for the list in the window's list column. */
  isPage = true,
): void {
  const kind = shownKind(open, memory);
  // A layout effect, so it comes before the list's effects: the window draws its list column
  // before the page, and a kind the list takes from a command (Alt+7, New connector) in the same
  // commit must not be named over with the remembered one.
  useLayoutEffect(() => {
    if (isPage && open === undefined) setOpen(kind);
  }, [isPage, open, setOpen, kind]);
}

/**
 * The kind the tab shows and the way to show another, for the view that draws the list. It names
 * no kind on its own: {@link useNamedKind} does, in the page.
 */
export function useLibraryKind(
  { open, setOpen }: KindSlot,
  memory: LibraryTabMemory,
): { readonly kind: LibraryItemKind; readonly setKind: (kind: LibraryItemKind) => void } {
  const kind = shownKind(open, memory);
  const setKind = useCallback(
    (next: LibraryItemKind) => {
      setOpen(next);
      memory.set(next);
    },
    [setOpen, memory],
  );
  return { kind, setKind };
}
