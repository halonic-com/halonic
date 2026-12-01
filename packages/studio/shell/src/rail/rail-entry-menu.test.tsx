// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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

/** The rail's menu while it is open; a closed menu stays drawn, hidden (HAL-22697). */
function openMenuIn(container: HTMLElement): HTMLElement | null {
  const menu = container.querySelector<HTMLElement>("[role=menu]");
  return menu !== null && isPopoverOpen(menu) ? menu : null;
}

function rightClick(target: Element): MouseEvent {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

/** A press or a release of a pointer button on `target`, as the page sees it. */
function pointer(target: Element, type: "pointerdown" | "pointerup"): void {
  act(() => {
    target.dispatchEvent(new Event(type, { bubbles: true }));
  });
}

/** Lets the task after a release run, where a right-click's menu opens. */
async function nextTask(): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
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

  // HAL-22697: on macOS and Linux `contextmenu` comes on the press, and its release light-dismisses
  // a menu already shown. The menu must have seen the press to wait for the release.
  it("keeps the menu open after the release of a right-click made on the press", async () => {
    const { container } = renderRail();
    const inbox = button(container, "Inbox");

    pointer(inbox, "pointerdown");
    rightClick(inbox);
    expect(isPopoverOpen(menuOf(container))).toBe(false);
    pointer(inbox, "pointerup");
    // The browser's light dismiss on that release closes whatever popover is open by then.
    const shownAtRelease = container.querySelector<HTMLElement>("[role=menu]");
    if (shownAtRelease !== null && isPopoverOpen(shownAtRelease)) {
      act(() => shownAtRelease.hidePopover());
    }
    await nextTask();

    const menu = menuOf(container);
    expect(isPopoverOpen(menu)).toBe(true);
    expect(menu.getAttribute("aria-label")).toBe("Inbox");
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

  // HAL-22697: under 900px the rail shows names below the buttons, which the menu must not cover.
  it("places the keyboard-opened menu below the entry's name, not only its button", () => {
    const root = document.documentElement;
    Object.defineProperty(root, "clientWidth", { configurable: true, value: 800 });
    Object.defineProperty(root, "clientHeight", { configurable: true, value: 600 });
    try {
      const { container } = renderRail();
      const inbox = button(container, "Inbox");
      const item = inbox.closest("li") as HTMLElement;
      vi.spyOn(item, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ x: 8, y: 100, width: 72, height: 64 }),
      );
      inbox.focus();
      press(inbox, "F10", { shiftKey: true });
      expect(menuOf(container).style.top).toBe("168px");
    } finally {
      Reflect.deleteProperty(root, "clientWidth");
      Reflect.deleteProperty(root, "clientHeight");
    }
  });

  it("has no menu for Settings, nor anywhere the host opens no windows", () => {
    const desktop = renderRail();
    expect(rightClick(button(desktop.container, "Settings")).defaultPrevented).toBe(false);
    expect(openMenuIn(desktop.container)).toBeNull();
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
      expect(openMenuIn(container)).toBeNull();
    }
  });
});
