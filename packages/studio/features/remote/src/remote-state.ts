import type { RemoteControl, RemoteState } from "@halonicjs/ports";

/**
 * Follows `remote.state()` until the function it gives back is called, calling `onState` with
 * each snapshot. A stream that fails or ends calls `onEnd` with the error, if any.
 */
export function followRemote(
  remote: RemoteControl,
  onState: (state: RemoteState) => void,
  onEnd: (error?: unknown) => void = () => undefined,
): () => void {
  return followStream(remote.state(), onState, onEnd);
}

/**
 * Follows `stream` until the function it gives back is called, calling `onItem` with each item.
 * A stream that fails or ends calls `onEnd` with the error, if any; after the stop, neither runs.
 */
export function followStream<Item>(
  stream: AsyncIterable<Item>,
  onItem: (item: Item) => void,
  onEnd: (error?: unknown) => void = () => undefined,
): () => void {
  const iterator = stream[Symbol.asyncIterator]();
  let live = true;
  const next = (): void => {
    iterator.next().then(
      (step) => {
        if (!live) return;
        if (step.done === true) {
          onEnd();
          return;
        }
        onItem(step.value);
        next();
      },
      (error: unknown) => {
        if (live) onEnd(error);
      },
    );
  };
  next();
  return () => {
    live = false;
    void iterator.return?.();
  };
}

/** The first snapshot of `remote.state()`, for a summary line that needs no updates. */
export function remoteNow(remote: RemoteControl): Promise<RemoteState> {
  return new Promise((resolve, reject) => {
    const stop = followRemote(
      remote,
      (state) => {
        stop();
        resolve(state);
      },
      (error) => reject(error ?? new Error("the host's remote state ended before it began")),
    );
  });
}
