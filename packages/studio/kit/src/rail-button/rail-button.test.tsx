// @vitest-environment jsdom
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildCss } from "../test/build-css.spec.ts";
import { fakePopover, isOpen, restorePopover } from "../test/popover.ts";
import { render, unmountAll } from "../test/render.tsx";
import { RailButton, type RailButtonProps } from "./rail-button.tsx";

beforeEach(() => {
  fakePopover();
});

afterEach(() => {
  unmountAll();
  restorePopover();
});

function renderButton(props: Partial<RailButtonProps> = {}) {
  const onSelect = vi.fn();
  const { container } = render(
    <RailButton
      label="Messenger"
      icon={(selected) => <svg data-selected={selected} />}
      selected={false}
      onSelect={onSelect}
      {...props}
    />,
  );
  const target = container.querySelector("button, a") as HTMLElement;
  const drawing = target.querySelector("svg")?.parentElement as HTMLElement;
  const tooltip = container.querySelector("[role=tooltip]") as HTMLElement;
  return { target, drawing, tooltip, onSelect };
}

verifies("kit.rail-button", () => {
  it("draws its 24px drawing in a 40px round target with the focus ring, unfilled at rest", () => {
    const { target, drawing } = renderButton();
    expect(target.tagName).toBe("BUTTON");
    expect(target.getAttribute("aria-label")).toBe("Messenger");
    expect(target.hasAttribute("aria-current")).toBe(false);
    expect(target.className).toContain("size-10");
    expect(target.className).toContain("rounded-full focus-ring");
    expect(target.className).toContain("hover:bg-surface-muted active:bg-surface-muted");
    expect(target.className).not.toMatch(/(^| )bg-/);
    expect(drawing.className).toContain("size-6");
    expect(target.querySelector("svg")?.getAttribute("data-selected")).toBe("false");
  });

  it("marks the selected one as the current page, filled, with its selected drawing", () => {
    const { target } = renderButton({ selected: true });
    expect(target.getAttribute("aria-current")).toBe("page");
    expect(target.className).toContain("aria-[current=page]:bg-surface-muted");
    expect(target.className).toContain("forced-colors:aria-[current=page]:border-[Highlight]");
    expect(target.querySelector("svg")?.getAttribute("data-selected")).toBe("true");
  });

  it("shows a count above 0 in the badge and says it after the name", () => {
    const { target } = renderButton({ selected: true, count: { value: 2, name: "2 unread" } });
    expect(target.getAttribute("aria-label")).toBe("Messenger, 2 unread");
    const badge = target.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(badge.textContent).toBe("2");
    expect(badge.className).toContain("-end-1.25 -top-0.75 grid h-5 min-w-5");
    expect(badge.className).toContain("bg-accent");
    expect(badge.className).toContain("ring-2 ring-canvas");
  });

  it("shows no badge for a count of 0", () => {
    const { target } = renderButton({ count: { value: 0, name: "0 unread" } });
    expect(target.getAttribute("aria-label")).toBe("Messenger");
    expect(target.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("calls onSelect on a click and never follows its address", () => {
    const { target, onSelect } = renderButton({ label: "Library", href: "#library" });
    expect(target.tagName).toBe("A");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => {
      target.dispatchEvent(click);
    });
    expect(onSelect).toHaveBeenCalledOnce();
    expect(click.defaultPrevented).toBe(true);
  });

  it("shows its name as a tooltip beside it on keyboard focus, without describing itself", () => {
    const { target, tooltip } = renderButton();
    expect(tooltip.textContent).toBe("Messenger");
    expect(target.hasAttribute("aria-describedby")).toBe(false);
    vi.spyOn(target, "matches").mockImplementation((selector) => selector === ":focus-visible");
    act(() => target.focus());
    expect(isOpen(tooltip)).toBe(true);
    expect(tooltip.dataset["side"]).toBe("beside");
  });

  it("marks a selected button that opened no page as current, not as the page", async () => {
    const { target } = renderButton({ selected: true, current: "true" });
    expect(target.getAttribute("aria-current")).toBe("true");
    expect(target.className).toContain("aria-[current=true]:bg-surface-muted");
    expect(target.className).toContain("forced-colors:aria-[current=true]:border-[Highlight]");
    expect(target.querySelector("svg")?.getAttribute("data-selected")).toBe("true");
    const css = await buildCss(["aria-[current=true]:bg-surface-muted"]);
    expect(css).toContain('[aria-current="true"]');
  });

  it("is not current while not selected", () => {
    const { target } = renderButton({ selected: false, current: "true" });
    expect(target.hasAttribute("aria-current")).toBe(false);
  });
});

verifies("kit.rail-button-motion", () => {
  it("scales the drawing on hover and press only when motion is allowed", async () => {
    const { drawing } = renderButton();
    const classes = drawing.className.split(" ");
    expect(classes).toEqual(
      expect.arrayContaining([
        "duration-(--duration-rail-hover)",
        "ease-press",
        "motion-safe:group-hover/rail-button:scale-110",
        "motion-safe:group-active/rail-button:scale-90",
        "group-active/rail-button:duration-(--duration-rail-press)",
      ]),
    );
    const css = await buildCss(["motion-safe:group-hover/rail-button:scale-110"]);
    expect(css).toContain("prefers-reduced-motion: no-preference");
  });

  it("doesn't scale the selected button, and eases its drawing back to 100%", () => {
    const { drawing } = renderButton({ selected: true });
    expect(drawing.className).not.toContain("scale");
    expect(drawing.className).toContain(
      "transition-transform duration-(--duration-rail-hover) ease-press",
    );
  });

  it("scales only under its own named group, not a group round it", () => {
    const { target, drawing } = renderButton();
    expect(target.className.split(" ")).toContain("group/rail-button");
    expect(drawing.className).not.toMatch(/group-(hover|active):/);
  });

  it("is the only kit part that grows or shrinks under the pointer or when pressed", async () => {
    const source = path.join(import.meta.dirname, "..");
    const files = (await readdir(source, { recursive: true })).filter(
      (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    const scaling: string[] = [];
    for (const file of files) {
      const text = await readFile(path.join(source, file), "utf8");
      // Named groups and variants in between too: `group-hover/rail-button:scale-110`,
      // `hover:motion-safe:scale-105`.
      if (/(hover|active)(\/[\w-]+)?:([\w-]+:)*scale-/.test(text))
        scaling.push(file.split(path.sep).join("/"));
    }
    expect(scaling).toEqual(["rail-button/rail-button.tsx"]);
  });
});

verifies("kit.rail-button-count-cap", () => {
  it("shows 99+ past 99 and still says the whole count", () => {
    const { target } = renderButton({ count: { value: 100, name: "100 unread" } });
    expect(target.getAttribute("aria-label")).toBe("Messenger, 100 unread");
    expect(target.querySelector('[aria-hidden="true"]')?.textContent).toBe("99+");
  });

  it("shows 99 as it is", () => {
    const { target } = renderButton({ count: { value: 99, name: "99 unread" } });
    expect(target.querySelector('[aria-hidden="true"]')?.textContent).toBe("99");
  });
});

/** A click as the browser sends it: `click` for the main button, `auxclick` for the middle one. */
function press(target: HTMLElement, type: "click" | "auxclick", init: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

verifies("kit.rail-button-new-tab", () => {
  it("calls onOpenInNewTab for a Ctrl-click, a Cmd-click and a middle click, not onSelect", () => {
    const onOpenInNewTab = vi.fn();
    const { target, onSelect } = renderButton({ label: "Inbox", onOpenInNewTab });
    press(target, "click", { ctrlKey: true });
    expect(onOpenInNewTab).toHaveBeenCalledTimes(1);
    press(target, "click", { metaKey: true });
    expect(onOpenInNewTab).toHaveBeenCalledTimes(2);
    press(target, "auxclick", { button: 1 });
    expect(onOpenInNewTab).toHaveBeenCalledTimes(3);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("still calls onSelect for a plain click", () => {
    const onOpenInNewTab = vi.fn();
    const { target, onSelect } = renderButton({ label: "Inbox", onOpenInNewTab });
    press(target, "click");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onOpenInNewTab).not.toHaveBeenCalled();
  });

  it("selects on a Ctrl-click or Cmd-click and ignores a middle click without onOpenInNewTab", () => {
    const { target, onSelect } = renderButton({ label: "Settings" });
    press(target, "click", { ctrlKey: true });
    press(target, "click", { metaKey: true });
    expect(onSelect).toHaveBeenCalledTimes(2);
    press(target, "auxclick", { button: 1 });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("never follows its address on a middle click, and leaves the other buttons alone", () => {
    const { target, onSelect } = renderButton({ label: "Library", href: "#library" });
    expect(press(target, "auxclick", { button: 1 }).defaultPrevented).toBe(true);
    // The right button's own click opens the context menu; it isn't the rail's to stop.
    expect(press(target, "auxclick", { button: 2 }).defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

/** A key as the browser sends it to the focused button. */
function key(target: HTMLElement, init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

verifies("kit.rail-button-new-tab-key", () => {
  it("calls onOpenInNewTab for Ctrl Enter and Cmd Enter, not onSelect, and is the whole press", () => {
    const onOpenInNewTab = vi.fn();
    const { target, onSelect } = renderButton({ label: "Inbox", onOpenInNewTab });
    // Prevented, so the browser sends no click of its own after it and the page opens once.
    expect(key(target, { key: "Enter", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(onOpenInNewTab).toHaveBeenCalledTimes(1);
    expect(key(target, { key: "Enter", metaKey: true }).defaultPrevented).toBe(true);
    expect(onOpenInNewTab).toHaveBeenCalledTimes(2);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("leaves a plain Enter to the browser, whose click still calls onSelect", () => {
    const onOpenInNewTab = vi.fn();
    const { target, onSelect } = renderButton({ label: "Inbox", onOpenInNewTab });
    expect(key(target, { key: "Enter" }).defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
    // The click the browser sends for an Enter it was left with.
    press(target, "click");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onOpenInNewTab).not.toHaveBeenCalled();
  });

  it("selects on Ctrl Enter or Cmd Enter without onOpenInNewTab, as a Ctrl-click does", () => {
    const { target, onSelect } = renderButton({ label: "Settings" });
    key(target, { key: "Enter", ctrlKey: true });
    key(target, { key: "Enter", metaKey: true });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("opens one tab while the keys are held, and none while an input method composes", () => {
    const onOpenInNewTab = vi.fn();
    const { target } = renderButton({ label: "Inbox", onOpenInNewTab });
    key(target, { key: "Enter", ctrlKey: true });
    // A repeat opens nothing, and is prevented: a browser that presses a button for Ctrl Enter
    // would otherwise send a click with Ctrl held at every repeat, which opens a tab too.
    expect(key(target, { key: "Enter", ctrlKey: true, repeat: true }).defaultPrevented).toBe(true);
    expect(key(target, { key: "Enter", metaKey: true, repeat: true }).defaultPrevented).toBe(true);
    key(target, { key: "Enter", ctrlKey: true, isComposing: true });
    expect(onOpenInNewTab).toHaveBeenCalledOnce();
  });

  it("leaves other keys with Ctrl held alone, and Escape still closes the tooltip", () => {
    const onOpenInNewTab = vi.fn();
    const { target, tooltip, onSelect } = renderButton({ label: "Inbox", onOpenInNewTab });
    expect(key(target, { key: "k", ctrlKey: true }).defaultPrevented).toBe(false);
    expect(onOpenInNewTab).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    vi.spyOn(target, "matches").mockImplementation((selector) => selector === ":focus-visible");
    act(() => target.focus());
    expect(isOpen(tooltip)).toBe(true);
    key(target, { key: "Escape" });
    expect(isOpen(tooltip)).toBe(false);
  });
});
