import { errorKindOf } from "@halonicjs/std";
import { engineWordsOf, errorReasonFor } from "@halonicjs/studio-shell";

/** The reason a failed read gives, as one sentence ending in a full stop. */
function failureReason(error: unknown): string {
  const message = errorReasonFor(error, engineWordsOf({}).notAnswering);
  return message.endsWith(".") ? message : `${message}.`;
}

/** After this long without the answer, the skeleton shows; a faster answer never flashes one (D10). */
export const SKELETON_AFTER_MS = 300;
/** After this long, "Still loading" and **Try again** show. */
export const STILL_LOADING_AFTER_MS = 10_000;

/**
 * Whether something has loaded: waiting for it, the reason it didn't, or the value. `gone` marks a
 * failure because the thing isn't there any more, so the screen can show the item-gone state.
 */
export type Load<Value> =
  | { readonly kind: "loading"; readonly skeleton: boolean; readonly slow: boolean }
  | {
      readonly kind: "failed";
      readonly reason: string;
      readonly retrying: boolean;
      readonly gone?: true;
    }
  | { readonly kind: "ready"; readonly value: Value };

/**
 * What one load asks and listens to. Keep it stable between renders (`useMemo`): a new one starts
 * the load over.
 */
export type LoadSource<Value> = {
  readonly fetch: () => Promise<Value>;
  /** Calls `onChange` when the answer may have changed; returns the way to stop. */
  readonly subscribe: (onChange: () => void) => () => void;
};

/** A running {@link watchLoad}. */
export interface LoadWatch {
  /** **Try again**; see {@link watchLoad}. */
  readonly retry: () => void;
  /** Stops listening and the timers; later answers are dropped. */
  readonly stop: () => void;
}

/** What a {@link watchLoad} tells its watcher. */
export interface LoadListener<Value> {
  /** Called with every new state. */
  readonly onChange: (load: Load<Value>) => void;
  /** Called when a read after **Try again** on a failure works. */
  readonly onRetried?: (() => void) | undefined;
}

/**
 * Reads a value, and again when the source says it may have changed. A read after the first keeps
 * the value, so a refresh never shows a skeleton (D1, D10). Only the newest read's answer is used,
 * and a failed read after the first keeps what is shown. **Try again** after a failure keeps the
 * failure with `retrying` true, never a skeleton, and calls `onRetried` when the read works.
 * **Try again** while still loading starts the skeleton and the timers over.
 */
export function watchLoad<Value>(
  source: LoadSource<Value>,
  listener: LoadListener<Value>,
): LoadWatch {
  let current: Load<Value> = { kind: "loading", skeleton: false, slow: false };
  let newestRead = 0;
  let stopped = false;
  // Set by a Try again after a failure, until that read is answered.
  let retryingFailure = false;
  let timers: ReturnType<typeof setTimeout>[] = [];

  const set = (next: Load<Value>) => {
    current = next;
    listener.onChange(next);
  };
  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  };
  const markWaited = (part: "skeleton" | "slow") => {
    if (current.kind === "loading") set({ ...current, [part]: true });
  };
  const startWaiting = () => {
    clearTimers();
    set({ kind: "loading", skeleton: false, slow: false });
    timers = [
      setTimeout(() => markWaited("skeleton"), SKELETON_AFTER_MS),
      setTimeout(() => markWaited("slow"), STILL_LOADING_AFTER_MS),
    ];
  };

  const read = () => {
    const mine = ++newestRead;
    source.fetch().then(
      (value) => {
        if (stopped || mine !== newestRead) return;
        clearTimers();
        set({ kind: "ready", value });
        if (!retryingFailure) return;
        retryingFailure = false;
        listener.onRetried?.();
      },
      (error: unknown) => {
        if (stopped || mine !== newestRead) return;
        retryingFailure = false;
        // A failed refresh keeps the value on screen, so the person's zoom stays (D9).
        if (current.kind === "ready") return;
        clearTimers();
        set({
          kind: "failed",
          reason: failureReason(error),
          retrying: false,
          ...(errorKindOf(error) === "not_found" && { gone: true }),
        });
      },
    );
  };

  startWaiting();
  read();
  const unsubscribe = source.subscribe(read);

  return {
    retry: () => {
      if (current.kind === "failed") {
        retryingFailure = true;
        set({ ...current, retrying: true });
      } else {
        startWaiting();
      }
      read();
    },
    stop: () => {
      stopped = true;
      clearTimers();
      unsubscribe();
    },
  };
}
