import {
  changesBetween,
  type ListChange,
  type ListPage,
  type ListRange,
  pageOf,
} from "@halonicjs/app";
import type { PairedPhone, RemoteControl } from "@halonicjs/ports";
import { followRemote } from "./remote-state.ts";

/** The list name a phones change carries. */
export const phonesList = "remote.phones";

/** Calls a {@link RemotePhones} listener gets: each change of the phones, by id. */
export type PhonesListener = (change: ListChange<PairedPhone>) => void;

/**
 * The phones paired with this computer, newest pairing first, read by range and changed by id
 * (`remote.phones-ranged`), so a screen on another renderer never needs the whole list. It follows
 * the host's `RemoteControl` from `start` until `dispose`. A stream that fails goes to `report`.
 */
export class RemotePhones {
  private phones: readonly PairedPhone[] = [];
  private readonly listeners = new Set<PhonesListener>();
  private stopFollowing: (() => void) | undefined;
  private readonly remote: RemoteControl;
  private readonly report: (error: unknown) => void;

  constructor(
    remote: RemoteControl,
    report: (error: unknown) => void = (error) =>
      console.error("Following the paired phones", error),
  ) {
    this.remote = remote;
    this.report = report;
  }

  /**
   * Follows the host's phones; resolves once their first list is in. A second call while following
   * only waits for nothing.
   *
   * @throws the host's error (as a rejection) when its state fails before the first list
   */
  start(): Promise<void> {
    if (this.stopFollowing !== undefined) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let first = true;
      this.stopFollowing = followRemote(
        this.remote,
        (state) => {
          this.take([...state.phones].reverse());
          if (first) resolve();
          first = false;
        },
        (error) => {
          this.stopFollowing = undefined;
          const failure = error ?? new Error("the host's remote state ended");
          if (first) reject(failure);
          else this.report(failure);
        },
      );
    });
  }

  /**
   * One range of the phones, newest pairing first.
   *
   * @throws ListCursorError when the range's cursor is a phone no longer paired
   */
  page(range: ListRange): ListPage<PairedPhone> {
    return pageOf(this.phones, range);
  }

  /** Calls `listener` with each change of the phones; the function it gives back stops that. */
  subscribe(listener: PhonesListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Stops following the host. */
  dispose(): void {
    this.stopFollowing?.();
    this.stopFollowing = undefined;
    this.listeners.clear();
  }

  private take(phones: readonly PairedPhone[]): void {
    const change = changesBetween(phonesList, this.phones, phones);
    this.phones = phones;
    const changed = change.added.length + change.updated.length + change.removed.length > 0;
    if (!changed) return;
    for (const listener of [...this.listeners]) listener(change);
  }
}
