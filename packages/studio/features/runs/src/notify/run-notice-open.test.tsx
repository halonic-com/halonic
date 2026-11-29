// @vitest-environment jsdom
import type { NoticeTarget, RunNoticeClicks } from "@halonicjs/studio-services";
import type { ItemRef, SidebarPlace, WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { WorkspaceRunsService, workspaceRunsFeed } from "../app/workspace-runs.ts";
import { RunsList } from "../runs-list.ts";
import { fakeSource } from "../source.test-helper.ts";
import { summaryWith } from "../summary.test-helper.ts";
import { unmountAll } from "../test-support/render.tsx";
import { followRunNotices } from "../ui/run-notice-host.tsx";
import { runsWindowOf } from "../ui/runs-window.test-helper.tsx";
import { openRunNotice } from "./run-notice-open.ts";

afterEach(unmountAll);

const failed = summaryWith({ id: "run_d_9x8y7z", status: "failed" });
const done = summaryWith({ id: "run_c_4f2a1b", status: "completed" });

/** A list that has loaded `failed` and `done`. */
/** A list whose first load ends only when the test says, with the runs or with an error. */
function waitingList() {
  const { source } = fakeSource([failed, done]);
  const real = source.list.bind(source);
  let finish: (outcome: "load" | "fail") => void = () => undefined;
  const first = new Promise<"load" | "fail">((resolve) => {
    finish = resolve;
  });
  let loads = 0;
  const list = new RunsList({
    ...source,
    list: async () => {
      loads += 1;
      if (loads === 1 && (await first) === "fail") throw new Error("the agent host didn't answer");
      return real();
    },
  });
  return { list, finish };
}

async function loadedList(): Promise<RunsList> {
  const list = new RunsList(fakeSource([failed, done]).source);
  await list.refresh();
  return list;
}

/** What the page opened, in order. */
interface Opened {
  readonly items: ItemRef[];
  readonly places: SidebarPlace[];
}

function openers(list: RunsList): Opened & Parameters<typeof openRunNotice>[1] {
  const items: ItemRef[] = [];
  const places: SidebarPlace[] = [];
  return {
    list,
    items,
    places,
    openItem: (item) => items.push(item),
    openPlace: (place) => places.push(place),
  };
}

/** Shell clicks with `pending` waiting, and a way to click later. */
function fakeClicks(pending: NoticeTarget | undefined) {
  let waiting = pending;
  const listeners = new Set<(target: NoticeTarget) => void>();
  // The shell hands the click over once; the service answers every call the same.
  const taken = Promise.resolve().then(() => {
    const click = waiting;
    waiting = undefined;
    return click;
  });
  const clicks: RunNoticeClicks = {
    takePending: () => taken,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const click = (target: NoticeTarget) => {
    for (const listener of listeners) listener(target);
  };
  return { clicks, click, listening: () => listeners.size };
}

function contextOf(list: RunsList, opened: Opened): WorkspaceContext {
  return {
    services: { get: () => list, find: () => list },
    openItem: (item: ItemRef) => opened.items.push(item),
    openPlace: (place: SidebarPlace) => opened.places.push(place),
  } as unknown as WorkspaceContext;
}

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

verifies("runs.run-notification-open", () => {
  describe("openRunNotice", () => {
    it("waits for the list's first load, then opens the run's page once", async () => {
      const { list, finish } = waitingList();
      const opened = openers(list);
      openRunNotice({ kind: "run", id: "run_d_9x8y7z" }, opened);
      expect(opened).toMatchObject({ items: [], places: [] });
      finish("load");
      await settled();
      await list.refresh();
      expect(opened.items).toEqual([{ kind: "run", hub: "acme", id: "run_d_9x8y7z" }]);
      expect(opened.places).toEqual([]);
    });

    it("opens Runs when the first load fails", async () => {
      const { list, finish } = waitingList();
      const opened = openers(list);
      openRunNotice({ kind: "run", id: "run_d_9x8y7z" }, opened);
      finish("fail");
      await settled();
      expect(opened).toMatchObject({ items: [], places: ["runs"] });
    });

    it("opens nothing once its wait is cancelled", async () => {
      const { list, finish } = waitingList();
      const opened = openers(list);
      openRunNotice({ kind: "run", id: "run_d_9x8y7z" }, opened)();
      finish("load");
      await settled();
      expect(opened).toMatchObject({ items: [], places: [] });
    });

    it("opens the run's page when the workspace lists it", async () => {
      const list = await loadedList();
      const opened = openers(list);
      openRunNotice({ kind: "run", id: "run_d_9x8y7z" }, opened);
      expect(opened.items).toEqual([{ kind: "run", hub: "acme", id: "run_d_9x8y7z" }]);
      expect(opened.places).toEqual([]);
    });

    it("opens Runs for a run the workspace doesn't list", async () => {
      const list = await loadedList();
      const opened = openers(list);
      openRunNotice({ kind: "run", id: "run_elsewhere" }, opened);
      expect(opened.items).toEqual([]);
      expect(opened.places).toEqual(["runs"]);
    });

    it("opens Runs on the Failed group for runs-failed", async () => {
      const list = await loadedList();
      const opened = openers(list);
      openRunNotice({ kind: "runs-failed", id: "failed" }, opened);
      expect(opened.places).toEqual(["runs"]);
      expect(list.requestedFailed).toBe(true);
    });

    it("opens nothing for a notification that isn't a run's", async () => {
      const list = await loadedList();
      const opened = openers(list);
      openRunNotice({ kind: "conversation", id: "chat-acme-2" }, opened);
      expect(opened).toMatchObject({ items: [], places: [] });
    });
  });

  describe("followRunNotices", () => {
    it("opens a pending run click once the page starts, and only once", async () => {
      const list = await loadedList();
      const opened: Opened = { items: [], places: [] };
      const { clicks } = fakeClicks({ kind: "run", id: "run_d_9x8y7z" });
      const context = contextOf(list, opened);
      // Started, stopped and started again, as React's checks do, then started once more.
      followRunNotices(clicks, () => context)();
      followRunNotices(clicks, () => context);
      await settled();
      followRunNotices(clicks, () => context);
      await settled();
      expect(opened.items).toEqual([{ kind: "run", hub: "acme", id: "run_d_9x8y7z" }]);
    });

    it("opens a live click that has no callback in this page", async () => {
      const list = await loadedList();
      const opened: Opened = { items: [], places: [] };
      const { clicks, click, listening } = fakeClicks(undefined);
      const stop = followRunNotices(clicks, () => contextOf(list, opened));
      await settled();
      click({ kind: "run", id: "run_c_4f2a1b" });
      expect(opened.items).toEqual([{ kind: "run", hub: "acme", id: "run_c_4f2a1b" }]);
      stop();
      expect(listening()).toBe(0);
    });
  });

  describe("the Runs page", () => {
    it("opens with the Failed group first, where a runs-failed click leads", async () => {
      const { source } = fakeSource([done, failed]);
      const feed = workspaceRunsFeed(source, "acme-ops");
      const services = {
        find: () => undefined,
        get: (key: unknown) => (key === WorkspaceRunsService ? feed : undefined),
      };
      const context = { services } as unknown as WorkspaceContext;
      const { listColumn } = runsWindowOf({ context });
      await act(() => feed.refresh());
      const headings = [...listColumn.querySelectorAll("h2")].map((each) => each.textContent);
      expect(headings[0]).toBe("Failed");
      expect(listColumn.querySelector(`[data-row-id="${failed.id}"]`)).not.toBeNull();
    });
  });
});
