import type { RunCanvasHost, RunsSource } from "@halonicjs/studio-feature-runs/api";
import { lazy, Suspense } from "react";
import type { WorkflowsHost } from "../api.ts";

// The canvas loads with the first open run, as it does with the first workflow page, so Runs'
// table never waits for it.
const LazyRunCanvas = lazy(async () => ({
  default: (await import("./run-canvas.tsx")).RunCanvas,
}));

/**
 * The run canvas Runs shows an open run on (`RunCanvasService`), drawn from this workspace's
 * workflows and runs. Loading the canvas stays in here, so Runs only calls `render`.
 */
export function runCanvasOf(host: WorkflowsHost, source: RunsSource): RunCanvasHost {
  return {
    render: (props) => (
      <Suspense fallback={null}>
        <LazyRunCanvas host={host} source={source} {...props} />
      </Suspense>
    ),
  };
}
