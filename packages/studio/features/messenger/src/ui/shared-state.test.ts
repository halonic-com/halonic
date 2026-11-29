import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { SharedState, sharedOf } from "./shared-state.ts";

verifies("messenger.framed-list", () => {
  it("gives the list and the page one state for the Messenger they both show", () => {
    const kept = new WeakMap<object, SharedState<number>>();
    const messenger = {};

    expect(sharedOf(kept, messenger, () => 0)).toBe(sharedOf(kept, messenger, () => 1));
    expect(sharedOf(kept, {}, () => 0)).not.toBe(sharedOf(kept, messenger, () => 0));
  });

  it("tells every view of a change, and nobody of the same value", () => {
    const shared = new SharedState(() => ({ count: 0 }));
    const list = vi.fn();
    const page = vi.fn();
    shared.subscribe(list);
    shared.subscribe(page);

    shared.set((last) => ({ count: last.count + 1 }));
    shared.set((last) => last);

    expect(shared.get()).toEqual({ count: 1 });
    expect(list).toHaveBeenCalledTimes(1);
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("stays while one view still reads it, and starts over once the last has gone", () => {
    const shared = new SharedState(() => 0);
    const listGone = shared.subscribe(() => undefined);
    const pageGone = shared.subscribe(() => undefined);
    shared.set(() => 5);

    listGone();
    expect(shared.get()).toBe(5);
    pageGone();
    expect(shared.get()).toBe(0);
  });
});
