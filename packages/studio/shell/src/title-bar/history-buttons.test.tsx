// @vitest-environment jsdom

import { RouteTable } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { act, useCallback, useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TabNavigation } from "../tabs/tab-navigation.ts";
import { currentLocation, type TabLocation, TabSet } from "../tabs/tab-set.ts";
import { installFakePopover } from "../test-support/fake-popover.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { HistoryButtons } from "./history-buttons.tsx";

const workflows: TabLocation = { key: "workflows", title: "Workflows" };
const reply: TabLocation = { key: "workflow/acme/reply", title: "Support reply", kind: "workflow" };

// Focusing an unavailable Back or Forward opens the kit Tooltip with its reason, a `popover`.
let uninstallPopover = (): void => {};

beforeEach(() => {
  uninstallPopover = installFakePopover();
});

afterEach(() => {
  unmountAll();
  uninstallPopover();
});

/** A page as the frame shows it: a `main` whose `h1` is the active tab's place. */
function Page({ tabs }: { readonly tabs: TabSet }) {
  useSyncExternalStore(
    useCallback((listener) => tabs.subscribe(listener), [tabs]),
    () => tabs.state,
  );
  return (
    <main>
      <h1>{currentLocation(tabs.active).title}</h1>
    </main>
  );
}

/** Back and Forward over one tab that went from Home to Workflows to Support reply, above its page. */
function renderButtons(tabs = new TabSet()) {
  tabs.openHere(workflows);
  tabs.openHere(reply);
  const navigation = new TabNavigation(tabs, new RouteTable(), (error) => {
    throw error;
  });
  const container = render(<HistoryButtons tabs={tabs} navigation={navigation} />);
  render(<Page tabs={tabs} />);
  return { tabs, container };
}

function button(container: HTMLElement, name: string): HTMLButtonElement {
  return container.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement;
}

/** Clicks `target` and waits for the navigation command it runs, which answers through a promise. */
async function click(target: Element | null, init: MouseEventInit = {}): Promise<MouseEvent> {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target?.dispatchEvent(event);
  });
  return event;
}

verifies("shell.title-bar", () => {
  describe("HistoryButtons", () => {
    it("goes Back and Forward in the active tab and follows it", async () => {
      const { tabs, container } = renderButtons();
      await click(button(container, "Back"));
      expect(currentLocation(tabs.active).title).toBe("Workflows");
      await click(button(container, "Forward"));
      expect(currentLocation(tabs.active).title).toBe("Support reply");
    });

    it("moves focus to the new page's h1 after Back and after Forward (a11y A3)", async () => {
      const { container } = renderButtons();
      const back = button(container, "Back");
      back.focus();
      await click(back);
      expect(document.activeElement?.tagName).toBe("H1");
      expect(document.activeElement?.textContent).toBe("Workflows");

      button(container, "Forward").focus();
      await click(button(container, "Forward"));
      expect(document.activeElement?.textContent).toBe("Support reply");
    });

    it("leaves focus on Back or Forward when there's nowhere to go", async () => {
      const { container } = renderButtons();
      const forward = button(container, "Forward");
      forward.focus();
      await click(forward);
      expect(document.activeElement).toBe(forward);
    });

    it("subscribes to the tab set once, not again on every render", async () => {
      const tabs = new TabSet();
      let subscribed = 0;
      const subscribe = tabs.subscribe.bind(tabs);
      tabs.subscribe = (listener) => {
        subscribed += 1;
        return subscribe(listener);
      };
      const { container } = renderButtons(tabs);
      const before = subscribed;
      await click(button(container, "Back"));
      await click(button(container, "Forward"));
      expect(subscribed).toBe(before);
    });

    it("keeps Back and Forward in the Tab order when there's nowhere to go, and says why", async () => {
      const { tabs, container } = renderButtons();
      const forward = button(container, "Forward");
      expect(forward.getAttribute("aria-disabled")).toBe("true");
      expect(forward.tabIndex).toBe(0);
      const reason = document.getElementById(forward.getAttribute("aria-describedby") ?? "");
      expect(reason?.textContent).toBe("Nothing to go forward to");
      expect(button(container, "Back").getAttribute("aria-disabled")).toBeNull();

      await click(forward);
      expect(currentLocation(tabs.active).title).toBe("Support reply");
      act(() => {
        tabs.back();
        tabs.back();
      });
      const back = button(container, "Back");
      expect(back.getAttribute("aria-disabled")).toBe("true");
      const backReason = document.getElementById(back.getAttribute("aria-describedby") ?? "");
      expect(backReason?.textContent).toBe("Nothing to go back to");
    });

    it("has no Assistant button until the Assistant lands", () => {
      const { container } = renderButtons();
      const names = [...container.querySelectorAll("button")].map((b) => b.ariaLabel);
      expect(names).toEqual(["Back", "Forward"]);
      const sizes = [...container.querySelectorAll("button")].map((b) => b.className);
      expect(sizes.every((name) => name.includes("size-control-md"))).toBe(true);
    });
  });
});
