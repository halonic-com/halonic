import type { LibraryItemKind } from "@halonicjs/app";
import type { PlaceSlotProps } from "@halonicjs/studio-shell";
import { useCallback, useEffect } from "react";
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
 * The kind the tab shows and the way to show another, for the view that draws the list. A tab that
 * names no kind yet gets the one it opens on, so a kind picked in another tab later doesn't change
 * what this one's page says.
 */
export function useLibraryKind(
  { open, setOpen }: KindSlot,
  memory: LibraryTabMemory,
): { readonly kind: LibraryItemKind; readonly setKind: (kind: LibraryItemKind) => void } {
  const kind = shownKind(open, memory);
  useEffect(() => {
    if (open === undefined) setOpen(kind);
  }, [open, setOpen, kind]);
  const setKind = useCallback(
    (next: LibraryItemKind) => {
      setOpen(next);
      memory.set(next);
    },
    [setOpen, memory],
  );
  return { kind, setKind };
}
