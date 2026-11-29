import { useState } from "react";
import { type PaneSlot, type PaneState, paneStateOf } from "./pane-state.ts";

/**
 * What's open in the Changes pane, in `slot` when the window keeps it, so the list column and the
 * page agree and what's open stays when the window crosses 900px (`shell.rail-frame`).
 */
export function usePaneState(slot: PaneSlot | undefined): PaneState {
  const [own, setOwn] = useState<string>();
  if (slot === undefined) return paneStateOf(own, setOwn);
  return paneStateOf(slot.open, slot.setOpen);
}
