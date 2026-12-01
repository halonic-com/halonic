// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { Registered } from "../points/point-store.ts";
import { homeRailEntry, type RailEntry, settingsRailEntry } from "../points/rail.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { installFakePopover, isPopoverOpen } from "../test-support/fake-popover.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import type { AppWindowId } from "../window/app-windows.ts";
import { IconRail } from "./icon-rail.tsx";

let removePopover: () => void = () => undefined;
let uninstallMedia: () => void = () => undefined;

beforeEach(() => {
  removePopover = installFakePopover();
  uninstallMedia = new FakeMediaQueries(1440).install();
});

afterEach(() => {
  unmountAll();
  removePopover();
  uninstallMedia();
});

const runsEntry: Registered<RailEntry> = {
  id: "runs",
  label: "Runs",
  icon: "runs",
  order: 50,
  holds: ["runs"],
  opens: "runs",
  shows: () => true,
  featureId: "runs",
};

const inboxEntry: Registered<RailEntry> = {
  id: "inbox",
  label: "Inbox",
  icon: "inbox",
  order: 40,
  holds: ["inbox"],
  opens: "inbox",
  shows: () => true,
  featureId: "inbox",
};

const entries: readonly Registered<RailEntry>[] = [
  { ...homeRailEntry, featureId: "shell" },
  inboxEntry,
  runsEntry,
  { ...settingsRailEntry, featureId: "shell" },
];

/** The rail with Home, Inbox, Runs and Settings; `opened` gets each window the menu opens. */
function renderRail(withWindows = true) {
  const opened: AppWindowId[] = [];
  const container = render(
    <IconRail
      entries={entries}
      tabs={new TabSet()}
      placeOfKind={() => undefined}
      onSettings={() => undefined}
      openAppWindow={withWindows ? (id) => opened.push(id) : undefined}
    />,
  );
  return { container, opened };
}

function button(container: HTMLElement, label: string): HTMLElement {
  const found = [...container.querySelectorAll<HTMLElement>("button")].find(
    (each) => each.getAttribute("aria-label")?.startsWith(label) === true,
  );
  if (found === undefined) throw new Error(`The rail has no ${label}.`);
  return found;
}

function menuOf(container: HTMLElement): HTMLElement {
  const menu = container.querySelector<HTMLElement>("[role=menu]");
  if (menu === null) throw new Error("The rail has no menu.");
  return menu;
}

function rightClick(target: Element): MouseEvent {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function press(target: Element, key: string, modifiers: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

verifies("shell.rail-entry-window", () => {
  it("opens an entry's menu on a right-click, with Open in new window, which opens its window", () => {
    const { container, opened } = renderRail();

    expect(rightClick(button(container, "Inbox")).defaultPrevented).toBe(true);
    const menu = menuOf(container);
    expect(isPopoverOpen(menu)).toBe(true);
    expect(menu.getAttribute("aria-label")).toBe("Inbox");
    const items = [...menu.querySelectorAll<HTMLElement>("[role=menuitem]")];
    expect(items.map((each) => each.textContent)).toEqual(["Open in new window"]);

    act(() => items[0]?.click());
    expect(opened).toEqual(["inbox"]);
  });

  it("opens the menu below the entry with Shift F10 or the Menu key", () => {
    for (const [key, modifiers] of [
      ["F10", { shiftKey: true }],
      ["ContextMenu", {}],
    ] as const) {
      const { container } = renderRail();
      const inbox = button(container, "Inbox");
      inbox.focus();
      expect(press(inbox, key, modifiers).defaultPrevented).toBe(true);
      expect(isPopoverOpen(menuOf(container))).toBe(true);
      expect(menuOf(container).getAttribute("aria-label")).toBe("Inbox");
      unmountAll();
    }
  });

  it("has no menu for Settings, nor anywhere the host opens no windows", () => {
    const desktop = renderRail();
    expect(rightClick(button(desktop.container, "Settings")).defaultPrevented).toBe(false);
    expect(desktop.container.querySelector("[role=menu]")).toBeNull();
    unmountAll();

    const browser = renderRail(false);
    expect(rightClick(button(browser.container, "Inbox")).defaultPrevented).toBe(false);
    expect(
      press(button(browser.container, "Inbox"), "F10", { shiftKey: true }).defaultPrevented,
    ).toBe(false);
  });

  // HAL-22694: their windows can't open a workspace until the desktop shell grants them (HAL-22634).
  it("has no menu for an entry whose window can't open a workspace yet, such as Home or Runs", () => {
    const { container } = renderRail();
    for (const label of ["Home", "Runs"]) {
      expect(rightClick(button(container, label)).defaultPrevented).toBe(false);
      expect(press(button(container, label), "F10", { shiftKey: true }).defaultPrevented).toBe(
        false,
      );
      expect(container.querySelector("[role=menu]")).toBeNull();
    }
  });
});
