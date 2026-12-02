import { errorKindOf } from "@halonicjs/std";
import type { WorkflowView } from "../api.ts";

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

/** The workflow's own load, as the page and the canvas read it. */
export type WorkflowLoad = Load<WorkflowView>;

/** Words a failed read's error as the one sentence a screen shows, such as `failureReason`. */
export type ReasonOf = (error: unknown) => string;

/** What one load asks and listens to. A new one starts the load over. */
export type LoadSource<Value> = {
  readonly fetch: () => Promise<Value>;
  /** Calls `onChange` when the answer may have changed; returns the way to stop. */
  readonly subscribe: (onChange: () => void) => () => void;
};

const waitingFresh: Load<never> = { kind: "loading", skeleton: false, slow: false };

/**
 * Reads a value, and again when the source says it may have changed. A read after the first keeps
 * the value on screen, so a refresh never shows a skeleton (D1, D10). Only the newest read's answer
 * is used, and a failed read after the first keeps what is shown. **Try again** after a failure
 * keeps the failure on screen with `retrying` true, never a skeleton, and calls `onRetried` when
 * the read works, so the screen can move focus off the button that is gone. **Try again** while
 * "Still loading" shows starts the skeleton and the timers over.
 *
 * Plain data and no renderer: a screen reads it through `useLoad`, a headless app directly.
 */
export class LoadStore<Value> {
  private load: Load<Value> = waitingFresh;
  private readonly listeners = new Set<() => void>();
  private newestRead = 0;
  // Set by a Try again after a failure, until that read is answered.
  private retryingFailure = false;
  private stopWatching: (() => void) | undefined;
  private timers: ReturnType<typeof setTimeout>[] = [];

  private readonly source: LoadSource<Value>;
  private readonly reasonOf: ReasonOf;
  private readonly onRetried: (() => void) | undefined;

  // `reasonOf` comes in rather than being imported, as the Studio's words load its screens.
  constructor(source: LoadSource<Value>, reasonOf: ReasonOf, onRetried?: () => void) {
    this.source = source;
    this.reasonOf = reasonOf;
    this.onRetried = onRetried;
  }

  /** The load as it is now; the same object until it changes. */
  readonly snapshot = (): Load<Value> => this.load;

  /** Calls `listener` after each change of the load; returns the way to stop. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Starts over: forgets the answer, reads, and reads again on every change of the source. */
  start(): void {
    this.stop();
    this.retryingFailure = false;
    this.wait();
    this.read();
    this.stopWatching = this.source.subscribe(this.read);
  }

  /** Stops listening and waiting; an answer still on its way is dropped. */
  stop(): void {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.newestRead += 1;
    this.clearTimers();
  }

  /** **Try again**: see the class's rules. */
  readonly retry = (): void => {
    const was = this.load;
    if (was.kind === "failed") {
      this.retryingFailure = true;
      this.set({ ...was, retrying: true });
    } else {
      this.wait();
    }
    this.read();
  };

  private readonly read = (): void => {
    const mine = ++this.newestRead;
    this.source.fetch().then(
      (value) => {
        if (mine !== this.newestRead) return;
        this.clearTimers();
        this.set({ kind: "ready", value });
        if (!this.retryingFailure) return;
        this.retryingFailure = false;
        this.onRetried?.();
      },
      (error: unknown) => {
        if (mine !== this.newestRead) return;
        this.retryingFailure = false;
        // A failed refresh keeps the value on screen, so the person's zoom stays (D9).
        if (this.load.kind === "ready") return;
        this.clearTimers();
        this.set({
          kind: "failed",
          reason: this.reasonOf(error),
          retrying: false,
          ...(errorKindOf(error) === "not_found" && { gone: true }),
        });
      },
    );
  };

  /** Shows the wait from its start: no skeleton for 300 ms, "Still loading" after 10 s. */
  private wait(): void {
    this.clearTimers();
    this.set(waitingFresh);
    this.timers = [
      setTimeout(() => this.waited({ skeleton: true }), SKELETON_AFTER_MS),
      setTimeout(() => this.waited({ slow: true }), STILL_LOADING_AFTER_MS),
    ];
  }

  private waited(change: { skeleton?: true; slow?: true }): void {
    if (this.load.kind !== "loading") return;
    this.set({ ...this.load, ...change });
  }

  private clearTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  private set(load: Load<Value>): void {
    if (load === this.load) return;
    this.load = load;
    for (const listener of this.listeners) listener();
  }
}
