import { errorReasonFor } from "@halonicjs/studio-shell";
import type { AgentPlacementState, AgentRef, AgentsHost } from "../api.ts";

/** What the host said of where the agent runs, or that it couldn't say. */
export type PlacementLoad =
  | { readonly kind: "loading" }
  /** Studio can't choose where agents run here (no agent host): only a desktop app line is drawn. */
  | { readonly kind: "unavailable" }
  | { readonly kind: "failed"; readonly reason: string }
  | { readonly kind: "loaded"; readonly placement: AgentPlacementState };

/** A running {@link watchPlacement}. */
export interface PlacementWatch {
  /** Reads it again; resolves when the answer is in, and never rejects. */
  readonly reload: () => Promise<void>;
  /** Stops listening and drops any answer still on its way. */
  readonly stop: () => void;
}

/**
 * Hands `show` where the agent runs on this computer, read at once and again after each change
 * of the workspace's files, since saving the agent's file can put the choice on hold.
 */
export function watchPlacement(
  host: AgentsHost,
  ref: AgentRef,
  show: (load: PlacementLoad) => void,
): PlacementWatch {
  // Counts the reads, so only the newest one's answer is used: a slow answer for another agent,
  // or one that arrives after the watch stopped, is dropped.
  let newestRead = 0;
  const reload = async () => {
    const mine = ++newestRead;
    let next: PlacementLoad;
    try {
      const placement = await host.placement(ref);
      next = placement === undefined ? { kind: "unavailable" } : { kind: "loaded", placement };
    } catch (error) {
      next = { kind: "failed", reason: errorReasonFor(error) };
    }
    if (mine === newestRead) show(next);
  };
  show({ kind: "loading" });
  void reload();
  const unsubscribe = host.subscribe(() => void reload());
  return {
    reload,
    stop: () => {
      unsubscribe();
      newestRead += 1;
    },
  };
}
