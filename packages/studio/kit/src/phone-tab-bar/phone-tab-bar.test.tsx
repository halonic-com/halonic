// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { render, unmountAll } from "../test/render.tsx";
import { type PhoneTab, PhoneTabBar } from "./phone-tab-bar.tsx";

afterEach(() => {
  unmountAll();
});

type View = "inbox" | "agents";

function tabs(inboxCount: number): PhoneTab<View>[] {
  return [
    {
      id: "inbox",
      label: "Inbox",
      icon: (picked) => <svg data-picked={picked} />,
      count: { value: inboxCount, name: `${inboxCount} waiting` },
    },
    { id: "agents", label: "Agents", icon: (picked) => <svg data-picked={picked} /> },
  ];
}

function renderBar(inboxCount: number) {
  const onSelect = vi.fn();
  const { container } = render(
    <PhoneTabBar
      label="Tim's laptop"
      tabs={tabs(inboxCount)}
      selected="inbox"
      onSelect={onSelect}
    />,
  );
  const nav = container.querySelector("nav");
  if (nav === null) throw new Error("No nav.");
  const [inbox, agents] = [...nav.querySelectorAll("button")];
  if (inbox === undefined || agents === undefined) throw new Error("No tabs.");
  return { nav, inbox, agents, onSelect };
}

verifies("kit.phone-tab-bar", () => {
  it("is a nav at the bottom, the picked tab current with its filled icon and its count", () => {
    const { nav, inbox, agents } = renderBar(3);
    expect(nav.getAttribute("aria-label")).toBe("Tim's laptop");
    expect(nav.className).toContain("border-t border-border");
    expect(nav.className).toContain("pb-safe-inset");
    expect(inbox.getAttribute("aria-current")).toBe("page");
    expect(agents.hasAttribute("aria-current")).toBe(false);
    expect(inbox.querySelector("svg")?.getAttribute("data-picked")).toBe("true");
    expect(agents.querySelector("svg")?.getAttribute("data-picked")).toBe("false");
    expect(inbox.querySelector(".bg-halo-tint")).not.toBeNull();
    // The chip is hidden; the name says the count once, after the label.
    expect(inbox.querySelector('span[aria-hidden="true"]')?.textContent).toContain("3");
    expect(inbox.getAttribute("aria-label")).toBe("Inbox, 3 waiting");
    expect(agents.getAttribute("aria-label")).toBe("Agents");
  });

  it("calls onSelect with the tapped tab's id", async () => {
    const { agents, onSelect } = renderBar(3);
    await act(async () => agents.click());
    expect(onSelect).toHaveBeenCalledWith("agents");
  });

  it("shows no count while it is 0", () => {
    const { inbox } = renderBar(0);
    expect(inbox.textContent).toBe("Inbox");
    expect(inbox.getAttribute("aria-label")).toBe("Inbox");
  });

  it("draws the running dot, problems after the warning mark, and links that it never follows", async () => {
    const onSelect = vi.fn();
    const { container } = render(
      <PhoneTabBar
        label="Places"
        tabs={[
          {
            id: "runs",
            label: "Runs",
            href: "#runs",
            icon: () => <svg />,
            running: { name: "1 running" },
          },
          {
            id: "team",
            label: "Team",
            href: "#team",
            icon: () => <svg />,
            count: { value: 2, name: "2 problems", tone: "attention" },
          },
        ]}
        selected="team"
        onSelect={onSelect}
      />,
    );
    const [runs, team] = [...container.querySelectorAll("nav a")];
    if (runs === undefined || team === undefined) throw new Error("No links.");
    expect(runs.getAttribute("href")).toBe("#runs");
    expect(runs.getAttribute("aria-label")).toBe("Runs, 1 running");
    expect(runs.querySelector('[aria-hidden="true"].absolute')?.className).toContain("bg-running");
    expect(team.getAttribute("aria-label")).toBe("Team, 2 problems");
    // The count follows the icon in the pill, rather than sitting on it (HAL-20667).
    const count = team.querySelector('[aria-hidden="true"]');
    expect(count?.querySelector("svg")).not.toBeNull();
    expect(count?.textContent).toContain("2");

    // Only the drawing is sized by its wrapper: sized there too, the 6px dot grew to the icon's
    // 20px and hid it (HAL-21386). e2e/phone-tab-bar.spec.ts measures both in a browser.
    for (const tab of [runs, team]) {
      const signal = tab.querySelector('[aria-hidden="true"]');
      expect(signal?.parentElement?.className).not.toContain("*:size-full");
      expect(tab.querySelector("svg")?.parentElement?.className).toContain("*:size-full");
      // A tab starts from its name's width, so a long name isn't cut while the bar has room.
      expect(tab.className).toContain("flex-auto");
    }
    expect(runs.querySelector('[aria-hidden="true"].absolute')?.className).toContain("size-1.5");
    expect(count?.className).toContain("min-w-icon-md");

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => runs.dispatchEvent(click));
    expect(click.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledWith("runs");
  });
});

verifies("kit.phone-tab-bar-count-cap", () => {
  it('shows a count above 99 as "99+", wider than the icon, while the name keeps the number', () => {
    const { inbox } = renderBar(120);
    const count = inbox.querySelector('span[aria-hidden="true"]');
    expect(count?.textContent).toMatch(/^99\+,/);
    // "99+" takes the chip's own width, growing away from the icon (HAL-20667).
    expect(count?.className.split(" ")).toContain("min-w-icon-md");
    expect(inbox.getAttribute("aria-label")).toBe("Inbox, 120 waiting");
  });

  it("shows 99 itself as a number in the icon's 20px box", () => {
    const { inbox } = renderBar(99);
    const count = inbox.querySelector('span[aria-hidden="true"]');
    expect(count?.textContent).toMatch(/^99,/);
    expect(count?.className.split(" ")).toContain("w-icon-md");
  });

  it("gives a counted pill no minimum width, so it still shrinks with its tab", () => {
    const { inbox } = renderBar(120);
    const pill = inbox.querySelector(".relative")?.parentElement;
    expect(pill?.className.split(" ")).toContain("max-w-full");
    expect(pill?.className).not.toMatch(/\bmin-w-/);
  });
});
