import type { FeatureServices, Studio } from "@halonicjs/studio-shell";

/** One thing a feature added to a Studio point in `register`, kept as data and never run. */
export interface Contribution {
  /** The feature's id. */
  readonly feature: string;
  /** The point, such as `places` or `commands`. */
  readonly point: string;
  /** The call on the point, such as `add`; `call` when the point itself was called. */
  readonly method: string;
  /** What the feature passed. */
  readonly value: unknown;
}

/**
 * A `Studio` for one feature's `register` with no shell behind it: `services` is the
 * real point, and every other point records what it gets. Nothing a feature contributes
 * is loaded, so a place's `load()` (which imports its screens) never runs.
 */
export function recordingStudio(
  featureId: string,
  services: FeatureServices,
  record: (contribution: Contribution) => void,
): Studio {
  const pointFor = (point: string): unknown =>
    // An arrow as the target, so a point that is itself a function (`persist`) can be called.
    new Proxy(() => undefined, {
      get: (_target, method) => (value: unknown) => {
        record({ feature: featureId, point, method: String(method), value });
        // Points return a remover; the headless app never removes anything.
        return () => undefined;
      },
      apply: (_target, _this, [value]: unknown[]) => {
        record({ feature: featureId, point, method: "call", value });
      },
    });
  const studio = new Proxy(
    { services },
    { get: (target, point) => (point === "services" ? target.services : pointFor(String(point))) },
  );
  // Every point the type lists is answered by the proxy above.
  return studio as unknown as Studio;
}
