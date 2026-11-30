import type { RunsSource } from "@halonicjs/studio-feature-runs/api";
import { useMemo } from "react";
import { useLoad } from "../page/use-load.tsx";
import type { RunsLoad } from "./runs-load.ts";

/**
 * Reads every run from the source, and again whenever it says a run started, changed or ended. Rows
 * update in place: a read after the first never shows a skeleton and a failed one keeps the rows
 * (R11). Only the newest read's answer counts.
 */
export function useRuns(
  source: RunsSource,
  onRetried?: () => void,
): { load: RunsLoad; retry: () => void } {
  const loadSource = useMemo(
    () => ({
      fetch: () => source.list(),
      subscribe: (onChange: () => void) => source.subscribe(onChange),
    }),
    [source],
  );
  const { load, retry } = useLoad(loadSource, onRetried);
  return { load: load.kind === "ready" ? { kind: "ready", runs: load.value } : load, retry };
}
