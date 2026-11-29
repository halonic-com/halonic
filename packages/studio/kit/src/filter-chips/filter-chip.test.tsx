// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CloseIcon } from "../icons/close-icon.tsx";
import { Menu } from "../menu/menu.tsx";
import { buttonNamed } from "../test/dialogs.tsx";
import { fakePopover, isOpen, restorePopover } from "../test/popover.ts";
import { click, render, unmountAll } from "../test/render.tsx";
import { FilterChip, type FilterChipProps } from "./filter-chip.tsx";
import { FilterChips } from "./filter-chips.tsx";

beforeEach(() => {
  fakePopover();
});

afterEach(() => {
  unmountAll();
  restorePopover();
});

function chipOf(props: FilterChipProps): HTMLButtonElement {
  const chip = render(<FilterChip {...props} />).container.querySelector("button");
  if (chip === null) throw new Error("no chip");
  return chip;
}

/** The classes a chip of the row has that say how it looks, without its padding. */
function lookOf(chip: Element): string[] {
  return chip.className.split(" ").filter((name) => !/^p[lrx]-/.test(name));
}

const dot = <span data-testid="dot" className="size-2 rounded-full" />;

verifies("kit.filter-chip", () => {
  it("is a 32px full-radius pill with a 48px touch hit area, 14px at 600 and the focus ring", () => {
    const chip = chipOf({ label: "acme", pressed: false });
    expect(chip.type).toBe("button");
    expect(chip.className).toContain("min-h-control-md");
    expect(chip.className).toContain("rounded-full border");
    expect(chip.className).toContain("text-body font-semibold");
    expect(chip.className).toContain("phone:hit-touch touch:hit-touch");
    expect(chip.className).toContain("focus-ring");
  });

  it("draws an off toggle with a border edge, muted words, the hover fill and no check", () => {
    const chip = chipOf({ label: "acme", pressed: false });
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    expect(chip.getAttribute("aria-label")).toBeNull();
    expect(chip.textContent).toBe("acme");
    expect(chip.className).toContain("border-border not-aria-disabled:hover:bg-surface-subtle");
    expect(chip.className).toContain("text-fg-muted pl-3 pr-3");
    expect(chip.querySelector("svg")).toBeNull();
  });

  it("draws an on toggle on accent-soft with the 12px check first, 8px in", () => {
    const chip = chipOf({ label: "acme", pressed: true });
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(chip.className).toContain(
      "border-transparent bg-accent-soft contrast-more:border-accent-text",
    );
    expect(chip.className).toContain("text-accent-text pl-2 pr-3");
    const check = chip.firstElementChild as HTMLElement;
    expect(check.getAttribute("aria-hidden")).toBe("true");
    expect(check.className).toContain("size-3");
    expect(check.querySelector("svg")).not.toBeNull();
  });

  it("looks like the chips of a FilterChips row, off and on", () => {
    const { container } = render(
      <>
        <FilterChips
          label="Filters"
          toggles={[
            { label: "Test runs", pressed: false, onChange: () => undefined },
            { label: "Failed", pressed: true, onChange: () => undefined },
          ]}
        />
        <FilterChip label="acme" pressed={false} narrows />
        <FilterChip label="beta" pressed narrows />
      </>,
    );
    // `narrows` adds only min-w-0; a row's toggle adds only its unavailable look.
    const rowLook = (name: string) =>
      lookOf(buttonNamed(container, name)).filter((part) => !part.startsWith("aria-disabled:"));
    const partLook = (name: string) =>
      lookOf(buttonNamed(container, name)).filter((part) => part !== "min-w-0");
    expect(partLook("acme").toSorted()).toEqual(rowLook("Test runs").toSorted());
    expect(partLook("beta").toSorted()).toEqual(rowLook("Failed").toSorted());
  });

  it("takes its name from `name` when it has one, and cuts its words at 160px", () => {
    const chip = chipOf({ label: "All", name: "All projects", pressed: true });
    expect(chip.getAttribute("aria-label")).toBe("All projects");
    const words = [...chip.querySelectorAll("span")].find((span) => span.textContent === "All");
    expect(words?.className).toBe("min-w-0 max-w-40 truncate");
  });

  it("calls onClick when the user presses it", async () => {
    const onClick = vi.fn();
    await click(chipOf({ label: "acme", pressed: false, onClick }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows a leading mark before the words in a 12px box that isn't read", () => {
    const chip = chipOf({ label: "acme", pressed: false, leading: dot });
    const box = chip.querySelector('[data-testid="dot"]')?.parentElement as HTMLElement;
    expect(box).toBe(chip.firstElementChild);
    expect(box.getAttribute("aria-hidden")).toBe("true");
    expect(box.className).toBe("inline-grid size-3 shrink-0 place-items-center");
  });

  it("shows the check before the leading mark while it is on", () => {
    const chip = chipOf({ label: "acme", pressed: true, leading: dot });
    expect(chip.firstElementChild?.querySelector("svg")).not.toBeNull();
    expect(chip.children[1]?.querySelector('[data-testid="dot"]')).not.toBeNull();
  });

  it("shows a trailing icon after the words at 12px, 8px in, and then no check", () => {
    const chip = chipOf({ label: "acme", pressed: true, leading: dot, trailing: <CloseIcon /> });
    expect(chip.querySelectorAll("svg")).toHaveLength(1);
    const icon = chip.lastElementChild as HTMLElement;
    expect(icon.querySelector("svg")).not.toBeNull();
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.className).toContain("size-3");
    expect(icon.className).toContain("*:size-full");
    expect(chip.className).toContain("text-accent-text pl-3 pr-2");
    expect(chip.firstElementChild?.querySelector('[data-testid="dot"]')).not.toBeNull();
  });

  it("shows a count after its words, over an opaque fill while the chip is on or hovered", () => {
    const count = { value: 7, name: "7 waiting" };
    const on = chipOf({ label: "All", pressed: true, count });
    expect(on.textContent).toBe("All7, 7 waiting");
    expect(on.querySelector(".sr-only")?.parentElement?.className).toContain("text-accent-text");
    expect(on.getAttribute("data-fill")).toBe("muted");
    expect(on.getAttribute("data-hover-fill")).toBeNull();
    const off = chipOf({ label: "All", pressed: false, count });
    expect(off.getAttribute("data-fill")).toBeNull();
    expect(off.getAttribute("data-hover-fill")).toBe("muted");
  });

  it("reads the count's name after its own name when it has both", () => {
    const chip = chipOf({
      label: "All",
      name: "All projects",
      pressed: true,
      count: { value: 7, name: "7 waiting" },
    });
    expect(chip.getAttribute("aria-label")).toBe("All projects, 7 waiting");
  });

  it("opens a Menu when it takes the menu's trigger props, with the off look and no aria-pressed", async () => {
    const { container } = render(
      <Menu
        trigger={(props) => <FilterChip label="+2" name="2 more projects" menu={props} />}
        entries={[{ id: "acme", label: "acme", onSelect: () => undefined }]}
      />,
    );
    const chip = buttonNamed(container, "2 more projects");
    expect(chip.textContent).toBe("+2");
    expect(chip.getAttribute("aria-haspopup")).toBe("menu");
    expect(chip.hasAttribute("aria-pressed")).toBe(false);
    expect(chip.className).toContain("border-border");
    expect(chip.className).toContain("text-fg-muted pl-3 pr-3");
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    await click(chip);
    expect(isOpen(menu)).toBe(true);
  });

  it("keeps its width in a row that doesn't wrap, and may narrow given `narrows`", () => {
    const fixed = chipOf({ label: "acme", pressed: false });
    expect(fixed.className.split(" ")).toContain("shrink-0");
    expect(fixed.className.split(" ")).not.toContain("min-w-0");
    const narrow = chipOf({ label: "acme", pressed: false, narrows: true });
    expect(narrow.className.split(" ")).toContain("min-w-0");
    expect(narrow.className.split(" ")).not.toContain("shrink-0");
  });
});
