import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeRuns } from "./fake-runs.test-helper.ts";
import { Inbox } from "./inbox.ts";
import { InboxViewState } from "./inbox-view-state.ts";
import { pendingApproval, waitingRun } from "./test-runs.test-helper.ts";

const r1 = waitingRun("r1", {
  approvals: [pendingApproval("call-1", "send_email", "2026-11-08T10:00:00Z")],
});

/** An Inbox with `r1` waiting, loaded, and its page state. */
async function loaded() {
  const runs = fakeRuns([r1]);
  const inbox = new Inbox(runs.runs);
  await inbox.refresh();
  return { inbox, view: new InboxViewState(inbox), runs };
}

afterEach(() => {
  vi.useRealTimers();
});

verifies("inbox.secret-hold", () => {
  it("opens a setup item with what it was asked to reach, once", () => {
    const view = new InboxViewState(new Inbox(fakeRuns([]).runs));
    view.openSetup("google", "gaccount_1", "secret");
    expect(view.takeOpenFocus()).toBe("secret");
    expect(view.takeOpenFocus()).toBeUndefined();
    view.openSetup("google", "gaccount_1");
    expect(view.takeOpenFocus()).toBeUndefined();
  });

  it("keeps a note aside in memory until it is taken, and drops it when the workspace closes", () => {
    const view = new InboxViewState(new Inbox(fakeRuns([]).runs));
    view.setAside("r1:call-1", "a note");
    expect(view.peekAside("r1:call-1")).toBe("a note");
    expect(view.takeAside("r1:call-1")).toBe("a note");
    expect(view.takeAside("r1:call-1")).toBeUndefined();
    view.setAside("r1:call-1", "another");
    view.dispose();
    expect(view.takeAside("r1:call-1")).toBeUndefined();
  });
});

describe("InboxViewState", () => {
  it("gives an ask to open an item once: a second take gets nothing", async () => {
    const { view } = await loaded();
    view.requestOpen("r1:call-1");

    expect(view.takeOpenRequest()?.key).toBe("r1:call-1");
    expect(view.takeOpenRequest()).toBeUndefined();
    expect(view.takeOpenFocus()).toBeUndefined();
  });

  it("gives an ask for the request form and its message once", () => {
    const view = new InboxViewState(new Inbox(fakeRuns([]).runs));
    view.requestNewRequest("Refund order #1042");

    expect(view.takeNewRequest()).toBe(true);
    expect(view.takeNewRequestText()).toBe("Refund order #1042");
    expect(view.takeNewRequest()).toBe(false);
    expect(view.takeNewRequestText()).toBeUndefined();
  });

  it("tells its listeners of each ask and each change of the Inbox's items, until they stop", async () => {
    const { view, runs, inbox } = await loaded();
    const heard = vi.fn();
    const stop = view.subscribe(heard);

    view.requestOpen("r1:call-1");
    view.requestNewRequest();
    runs.change([]);
    await inbox.refresh();
    expect(heard).toHaveBeenCalledTimes(3);

    stop();
    view.requestOpen("r1:call-1");
    runs.change([r1]);
    await inbox.refresh();
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it("drops the asks when the workspace closes", async () => {
    const { view } = await loaded();
    view.requestOpen("r1:call-1", "secret");
    view.requestNewRequest("Hi");

    view.dispose();

    expect(view.takeOpenRequest()).toBeUndefined();
    expect(view.takeOpenFocus()).toBeUndefined();
    expect(view.takeNewRequest()).toBe(false);
    expect(view.takeNewRequestText()).toBeUndefined();
  });

  it("starts no timer: an ask waits for the page, not for a clock", async () => {
    const { view } = await loaded();
    vi.useFakeTimers();

    view.requestOpen("r1:call-1");
    view.requestNewRequest("Hi");
    view.setAside("r1:call-1", "a note");
    view.subscribe(() => {})();

    expect(vi.getTimerCount()).toBe(0);
  });
});
