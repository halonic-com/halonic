import { useEffect, useState } from "react";
import { type AnnounceState, DockedRunAnnouncer } from "./run-announcement.ts";
import type { ShownRun } from "./run-strip.ts";

/** While the run's card is docked, reads each change of its standing ({@link DockedRunAnnouncer}). */
export function useAnnounceDockedRun(
  run: ShownRun | undefined,
  docked: boolean,
  announceState: AnnounceState | undefined,
): void {
  const [announcer] = useState(() => new DockedRunAnnouncer());
  useEffect(
    () => announcer.see(run, docked, announceState),
    [announcer, run, docked, announceState],
  );
}
