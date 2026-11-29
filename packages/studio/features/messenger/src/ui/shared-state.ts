/**
 * One value the Messenger's list and its page both read. In the Studio window the list is drawn in
 * the window's list column and the chat in the page (`messenger.framed-list`): two views with no
 * parent of their own, so what they share is kept here, for the Messenger they both show. Every
 * view that reads it draws again on a change, in the same pass. Once no view reads it any more it
 * starts over, so it lasts as long as the page does, as a view's own state.
 */
export class SharedState<T> {
  private readonly start: () => T;
  private held: { readonly value: T } | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(start: () => T) {
    this.start = start;
  }

  /** The value now; made by `start` the first time, and again after every view has gone. */
  get(): T {
    this.held ??= { value: this.start() };
    return this.held.value;
  }

  /** Changes the value and tells every view that reads it; the same value tells nobody. */
  set(change: (last: T) => T): void {
    const last = this.get();
    const next = change(last);
    if (Object.is(next, last)) return;
    this.held = { value: next };
    for (const listener of [...this.listeners]) listener();
  }

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.held = undefined;
    };
  }
}

/** The shared state `kept` holds for `owner`, the Messenger; made the first time it's asked for. */
export function sharedOf<T>(
  kept: WeakMap<object, SharedState<T>>,
  owner: object,
  start: () => T,
): SharedState<T> {
  const known = kept.get(owner);
  if (known !== undefined) return known;
  const made = new SharedState(start);
  kept.set(owner, made);
  return made;
}
