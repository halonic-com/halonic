// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act, useEffect, useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import { createShell } from "../shell.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { PHONE_WIDTH, renderPhoneWindow, settle } from "../test-support/phone-window.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";
import { activeItemOf } from "./active-item.ts";
import { PlaceOpenItems } from "./place-open-items.ts";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

const runs = { key: "runs", title: "Runs" };
const agents = { key: "agents", title: "Agents" };
const r1 = { kind: "run", hub: "acme", id: "r1" } as const;

/** A tab set on Runs, its open items and the `activeItem` that reads both. */
function onRuns() {
  const tabs = new TabSet();
  tabs.openHere(runs);
  const openItems = new PlaceOpenItems(tabs);
  const source = activeItemOf(tabs, openItems);
  const heard = { count: 0 };
  source.subscribe(() => {
    heard.count += 1;
  });
  const runsTab = tabs.state.activeId;
  return { tabs, openItems, source, heard, runsTab };
}

/** A feature with a Runs place and a Messenger entry page, whose views put their context in `seen`. */
function recordingFeature(seen: Map<string, WorkspaceContext>) {
  const recording = (name: string) => () => ({
    [name]: ({ context }: { context: WorkspaceContext }) => {
      seen.set(name, context);
      return null;
    },
  });
  return defineFeature({
    id: "runs",
    title: "Runs",
    register(studio) {
      studio.places.add({ id: "runs", view: "runs", load: async () => recording("runs")() });
      studio.rail.add({
        id: "messenger",
        label: "Messenger",
        icon: "messenger",
        order: 30,
        holds: ["messenger"],
        opens: "messenger",
        shows: () => true,
        page: { view: "messenger", load: async () => recording("messenger")() },
      });
    },
  });
}

let restoreMedia: () => void;
let restoreModal: () => void;

beforeEach(() => {
  restoreMedia = new FakeMediaQueries(1280).install();
  restoreModal = fakeShowModal();
});

afterEach(() => {
  unmountAll();
  restoreModal();
  restoreMedia();
});

verifies("shell.page-item", () => {
  it("gives the item a place's page set as activeItem, and tells a listener", () => {
    const { openItems, source, heard, runsTab } = onRuns();

    openItems.setPageItem(runsTab, runs.key, runs.key, r1);

    expect(source.get()).toEqual(r1);
    expect(heard.count).toBe(1);
  });

  it("drops it once the tab opens another place, and Back doesn't bring it back", () => {
    const { tabs, openItems, source, runsTab } = onRuns();
    openItems.setPageItem(runsTab, runs.key, runs.key, r1);

    tabs.openHere(agents);
    expect(source.get()).toBeNull();
    tabs.back();

    expect(source.get()).toBeNull();
  });

  it("is null while another tab is active, and back when the Runs tab is", () => {
    const { tabs, openItems, source, heard, runsTab } = onRuns();
    openItems.setPageItem(runsTab, runs.key, runs.key, r1);

    tabs.newTab();
    expect(source.get()).toBeNull();
    tabs.activate(runsTab);

    expect(source.get()).toEqual(r1);
    expect(heard.count).toBe(3);
  });

  it("is null after the page clears it, and tells a listener", () => {
    const { openItems, source, heard, runsTab } = onRuns();
    openItems.setPageItem(runsTab, runs.key, runs.key, r1);

    openItems.setPageItem(runsTab, runs.key, runs.key, null);

    expect(source.get()).toBeNull();
    expect(heard.count).toBe(2);
  });

  it("keeps no item for a tab that closed or left the place", () => {
    const { tabs, openItems, runsTab } = onRuns();
    openItems.setPageItem(runsTab, runs.key, runs.key, r1);
    tabs.close(runsTab);
    expect(openItems.pageItemOf(runsTab, runs.key)).toBeUndefined();

    tabs.openHere(runs);
    const reopened = tabs.state.activeId;
    openItems.setPageItem(reopened, runs.key, runs.key, r1);
    tabs.openHere(agents);

    expect(openItems.pageItemOf(reopened, runs.key)).toBeUndefined();
  });

  it("leaves another place's item in the same tab when one place clears its own", () => {
    const { tabs, openItems, source, runsTab } = onRuns();

    tabs.openHere(agents);
    openItems.setPageItem(runsTab, agents.key, agents.key, r1);
    openItems.setPageItem(runsTab, runs.key, runs.key, null);

    expect(source.get()).toEqual(r1);
  });

  it("gives no setPageItem to a rail entry's page in a desktop tab, only to a place's", async () => {
    const seen = new Map<string, WorkspaceContext>();
    const { workspace } = renderPhoneWindow([recordingFeature(seen)]);
    await settle();

    act(() => workspace.tabs.openHere({ key: "messenger", title: "Messenger" }));
    await settle();
    act(() => workspace.tabs.openHere(runs));
    await settle();

    expect(seen.get("messenger")).toBeDefined();
    expect(seen.get("messenger")?.setPageItem).toBeUndefined();
    expect(seen.get("runs")?.setPageItem).toBeInstanceOf(Function);
  });

  it("gives no setPageItem to a place's page on a phone", async () => {
    restoreMedia();
    restoreMedia = new FakeMediaQueries(PHONE_WIDTH).install();
    const seen = new Map<string, WorkspaceContext>();
    const { tapPlace } = renderPhoneWindow([recordingFeature(seen)]);
    await settle();

    tapPlace("Runs");
    await settle();

    expect(seen.get("runs")).toBeDefined();
    expect(seen.get("runs")?.setPageItem).toBeUndefined();
  });

  it("reaches a place's view in a desktop tab, whose clear the status bar hears", async () => {
    const seen: { context?: WorkspaceContext } = {};
    function RunsView({ context }: { context: WorkspaceContext }) {
      const { setPageItem } = context;
      const [open, setOpen] = useState(true);
      useEffect(() => setPageItem?.(open ? r1 : null), [open, setPageItem]);
      return (
        <button type="button" onClick={() => setOpen(false)}>
          {"Close the run"}
        </button>
      );
    }
    const feature = defineFeature({
      id: "runs",
      title: "Runs",
      register(studio) {
        studio.places.add({ id: "runs", view: "RunsView", load: async () => ({ RunsView }) });
        studio.statusBar.add({
          id: "item",
          order: 10,
          view: "Item",
          load: async () => ({
            Item: ({ context }: { context: WorkspaceContext }) => {
              seen.context = context;
              return null;
            },
          }),
        });
      },
    });
    const shell = createShell({ features: [feature], timers: new FakeTimers() });
    const services = new MapTarget();
    shell.services.instantiate(services);
    const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
    render(
      <StudioWindow
        shell={shell}
        workspace={workspace}
        host="desktop-app"
        platform="windows"
        language="en"
      />,
    );
    await settle();
    act(() => workspace.tabs.openHere(runs));
    await settle();

    expect(seen.context?.activeItem?.get()).toEqual(r1);
    expect(seen.context?.setPageItem).toBeUndefined();
    expect(seen.context?.shown?.()).toEqual({ place: "runs" });
    const heard = { count: 0 };
    seen.context?.activeItem?.subscribe(() => {
      heard.count += 1;
    });
    const close = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Close the run",
    );
    act(() => close?.click());

    expect(seen.context?.activeItem?.get()).toBeNull();
    expect(heard.count).toBe(1);
  });
});
