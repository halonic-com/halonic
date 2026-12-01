// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createAnnouncer } from "../announcer/announcer.ts";
import type { Registered } from "../points/point-store.ts";
import { homeRailEntry, type RailEntry, settingsRailEntry } from "../points/rail.ts";
import { currentLocation, TabSet } from "../tabs/tab-set.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { IconRail } from "./icon-rail.tsx";

afterEach(unmountAll);

function entry(
  fields: Partial<RailEntry> & Pick<RailEntry, "id" | "holds">,
): Registered<RailEntry> {
  return {
    label: fields.id,
    icon: fields.id,
    order: 10,
    opens: fields.id,
    shows: () => true,
    featureId: "test",
    ...fields,
  };
}

const entries = [
  { ...settingsRailEntry, featureId: "shell" },
  { ...homeRailEntry, featureId: "shell" },
  entry({ id: "inbox", label: "Inbox", holds: ["inbox"] }),
  entry({ id: "runs", label: "Runs", holds: ["runs"] }),
  // An entry a feature added before its page: it opens nothing.
  entry({ id: "messenger", label: "Messenger", holds: ["team"], opens: undefined }),
];

function renderRail() {
  const tabs = new TabSet();
  const timers = new FakeTimers();
  const announcer = createAnnouncer({ timers });
  const said: string[] = [];
  announcer.mountRegions({
    polite: { say: (text) => said.push(text) },
    assertive: { say: (text) => said.push(text) },
  });
  let settingsOpened = 0;
  const container = render(
    <>
      <IconRail
        entries={entries}
        tabs={tabs}
        placeOfKind={() => undefined}
        announcer={announcer}
        onSettings={() => {
          settingsOpened += 1;
        }}
      />
      <main>
        <h1 tabIndex={-1}>Page</h1>
      </main>
    </>,
  );
  const button = (name: string) =>
    container.querySelector(`nav [aria-label="${name}"]`) as HTMLButtonElement;
  return {
    tabs,
    button,
    /** The key each tab shows, in strip order. */
    shown: () => tabs.state.tabs.map((tab) => currentLocation(tab).key),
    here: () => currentLocation(tabs.active).key,
    selected: () =>
      [...container.querySelectorAll("nav [aria-current]")].map((each) =>
        each.getAttribute("aria-label"),
      ),
    /** What was read out once the announcer's flush has run. */
    announced: () => {
      timers.advance(0);
      return said;
    },
    settingsOpened: () => settingsOpened,
  };
}

/** A click as the browser sends it: `click` for the main button, `auxclick` for the middle one. */
function press(target: HTMLElement, type: "click" | "auxclick", init: MouseEventInit = {}) {
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });
}

const newTabClicks: readonly (readonly [string, "click" | "auxclick", MouseEventInit])[] = [
  ["a Ctrl-click", "click", { ctrlKey: true }],
  ["a Cmd-click", "click", { metaKey: true }],
  ["a middle click", "auxclick", { button: 1 }],
];

verifies("shell.rail-new-tab", () => {
  describe("an entry with a page", () => {
    it.each(newTabClicks)(
      "opens in a new tab next to the active one on %s, which stays active",
      (_name, type, init) => {
        const rail = renderRail();
        press(rail.button("Inbox"), type, init);
        expect(rail.shown()).toEqual(["home", "inbox"]);
        expect(rail.here()).toBe("home");
        expect(rail.selected()).toEqual(["Home"]);
        expect(rail.announced()).toEqual(["Opened Inbox in a new tab."]);
        // The focus stays where it was: nothing moved under the person.
        expect(document.activeElement?.tagName).not.toBe("H1");
      },
    );

    it("opens no second tab for a page a tab already shows, and says so", () => {
      const rail = renderRail();
      press(rail.button("Inbox"), "click", { ctrlKey: true });
      press(rail.button("Inbox"), "auxclick", { button: 1 });
      expect(rail.shown()).toEqual(["home", "inbox"]);
      expect(rail.announced()).toEqual([
        "Opened Inbox in a new tab.",
        "Inbox is already open in a tab.",
      ]);
    });

    it("still opens in the active tab on a plain click", () => {
      const rail = renderRail();
      press(rail.button("Runs"), "click");
      expect(rail.shown()).toEqual(["runs"]);
      expect(rail.selected()).toEqual(["Runs"]);
      expect(document.activeElement?.tagName).toBe("H1");
      expect(rail.announced()).toEqual([]);
    });
  });

  describe("nothing to open in a tab", () => {
    it("opens no tab for an entry with no page yet", () => {
      const rail = renderRail();
      for (const [, type, init] of newTabClicks) press(rail.button("Messenger"), type, init);
      expect(rail.shown()).toEqual(["home"]);
      expect(rail.announced()).toEqual([]);
    });

    it("opens Settings' dialog on a Ctrl-click, and no tab on a middle click", () => {
      const rail = renderRail();
      press(rail.button("Settings"), "click", { ctrlKey: true });
      expect(rail.settingsOpened()).toBe(1);
      press(rail.button("Settings"), "auxclick", { button: 1 });
      expect(rail.settingsOpened()).toBe(1);
      expect(rail.shown()).toEqual(["home"]);
    });
  });
});

/**
 * A key on the focused entry, as the browser sends it: the keydown, then the click a browser makes
 * of an Enter nothing prevented.
 */
function pressKey(target: HTMLElement, init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.focus();
    target.dispatchEvent(event);
  });
  if (!event.defaultPrevented && init.key === "Enter") press(target, "click");
}

const newTabKeys: readonly (readonly [string, KeyboardEventInit])[] = [
  ["Ctrl Enter", { key: "Enter", ctrlKey: true }],
  ["Cmd Enter", { key: "Enter", metaKey: true }],
];

verifies("shell.rail-new-tab-key", () => {
  describe("an entry with a page", () => {
    it.each(newTabKeys)(
      "opens in a new tab next to the active one on %s, which stays active",
      (_name, init) => {
        const rail = renderRail();
        pressKey(rail.button("Inbox"), init);
        expect(rail.shown()).toEqual(["home", "inbox"]);
        expect(rail.here()).toBe("home");
        expect(rail.selected()).toEqual(["Home"]);
        expect(rail.announced()).toEqual(["Opened Inbox in a new tab."]);
        // The focus stays on the entry, so the next key goes on from there.
        expect(document.activeElement).toBe(rail.button("Inbox"));
      },
    );

    it("opens no second tab for a page a tab already shows, and says so", () => {
      const rail = renderRail();
      pressKey(rail.button("Inbox"), { key: "Enter", ctrlKey: true });
      pressKey(rail.button("Inbox"), { key: "Enter", ctrlKey: true });
      expect(rail.shown()).toEqual(["home", "inbox"]);
      expect(rail.announced()).toEqual([
        "Opened Inbox in a new tab.",
        "Inbox is already open in a tab.",
      ]);
    });

    it("still opens in the active tab on a plain Enter", () => {
      const rail = renderRail();
      pressKey(rail.button("Runs"), { key: "Enter" });
      expect(rail.shown()).toEqual(["runs"]);
      expect(rail.selected()).toEqual(["Runs"]);
      expect(document.activeElement?.tagName).toBe("H1");
      expect(rail.announced()).toEqual([]);
    });
  });

  describe("nothing to open in a tab", () => {
    it("opens no tab for an entry with no page yet", () => {
      const rail = renderRail();
      for (const [, init] of newTabKeys) pressKey(rail.button("Messenger"), init);
      expect(rail.shown()).toEqual(["home"]);
      expect(rail.announced()).toEqual([]);
    });

    it("opens Settings' dialog on Ctrl Enter, and no tab", () => {
      const rail = renderRail();
      pressKey(rail.button("Settings"), { key: "Enter", ctrlKey: true });
      expect(rail.settingsOpened()).toBe(1);
      expect(rail.shown()).toEqual(["home"]);
    });
  });
});
