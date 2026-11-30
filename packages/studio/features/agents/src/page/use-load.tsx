import { useCallback, useEffect, useRef, useState } from "react";
import { type Load, type LoadSource, type LoadWatch, watchLoad } from "./load.ts";

export type { Load, LoadSource } from "./load.ts";
export { SKELETON_AFTER_MS, STILL_LOADING_AFTER_MS } from "./load.ts";

/** The value a screen shows before the first watch reports. */
const STARTING: Load<never> = { kind: "loading", skeleton: false, slow: false };

/**
 * Reads a value while the screen is open; see {@link watchLoad}. `onRetried` lets the screen move
 * focus off the **Try again** button that is gone.
 */
export function useLoad<Value>(
  source: LoadSource<Value>,
  onRetried?: () => void,
): {
  readonly load: Load<Value>;
  readonly retry: () => void;
} {
  const [load, setLoad] = useState<Load<Value>>(STARTING);
  const watch = useRef<LoadWatch | undefined>(undefined);
  const retried = useRef(onRetried);
  retried.current = onRetried;

  useEffect(() => {
    const started = watchLoad(source, {
      onChange: setLoad,
      onRetried: () => retried.current?.(),
    });
    watch.current = started;
    return started.stop;
  }, [source]);

  const retry = useCallback(() => watch.current?.retry(), []);
  return { load, retry };
}
