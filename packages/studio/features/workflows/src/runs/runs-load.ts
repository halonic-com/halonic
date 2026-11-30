import type { SourcedRun } from "@halonicjs/studio-feature-runs/api";

/** Whether the runs have loaded once: waiting for them, why not, or the runs. */
export type RunsLoad =
  | { readonly kind: "loading"; readonly skeleton: boolean; readonly slow: boolean }
  | { readonly kind: "failed"; readonly reason: string; readonly retrying: boolean }
  | { readonly kind: "ready"; readonly runs: readonly SourcedRun[] };
