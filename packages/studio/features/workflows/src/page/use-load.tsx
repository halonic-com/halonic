import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { failureReason } from "../list/list-words.ts";
import { type Load, type LoadSource, LoadStore } from "./load-store.ts";

/**
 * A screen's {@link LoadStore}: reads `source` while the screen shows. Keep `source` stable between
 * renders (`useMemo`): a new one starts the load over.
 */
export function useLoad<Value>(
  source: LoadSource<Value>,
  onRetried?: () => void,
): {
  readonly load: Load<Value>;
  readonly retry: () => void;
} {
  const retried = useRef(onRetried);
  retried.current = onRetried;
  const store = useMemo(
    () => new LoadStore(source, failureReason, () => retried.current?.()),
    [source],
  );
  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);
  const load = useSyncExternalStore(store.subscribe, store.snapshot);
  return { load, retry: store.retry };
}
