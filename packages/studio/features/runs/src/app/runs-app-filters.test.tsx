// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { unmountAll } from "../test-support/render.tsx";
import {
  buttonsIn,
  clickButton,
  row,
  show,
  shownIds,
  teamRun,
  textFilter,
  type,
} from "./filters.test-helper.tsx";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

const support = row("w-support", { title: "Support reply", startedAt: "2026-11-25T09:00:00Z" });
const nightly = row("w-nightly");
const team = teamRun("a-team", {
  title: "Ada · CTO",
  line: "ACME-7 Fix the login",
  where: "Paperclip · Acme",
});

/** Scrolls the list column by `by`, with the text filter's block `blockTop` below its top. */
function scrollColumn(root: HTMLElement, by: number, blockTop: number) {
  const column = root.querySelector<HTMLElement>('[data-part="list-column"]');
  const block = root.querySelector<HTMLElement>('[data-part="runs-filter-text"]');
  if (column === null || block === null) throw new Error("No list column or text filter");
  vi.spyOn(block, "getBoundingClientRect").mockReturnValue(new DOMRect(0, blockTop, 300, 56));
  act(() => {
    column.scrollTop = by;
    column.dispatchEvent(new Event("scroll"));
  });
}

/** The class of a block of the head. */
function blockClass(root: HTMLElement, part: "runs-filter-text" | "runs-filter-chips") {
  return root.querySelector(`[data-part="${part}"]`)?.className ?? "";
}

verifies("runs.app-filters", () => {
  describe("the Runs app's filter head", () => {
    it("filters the column and the table together, and the table says how many show", () => {
      const { root, said } = show([support, nightly, team]);
      type(root, "support");
      expect(shownIds(root)).toEqual({ column: [support.id], table: [support.id] });
      expect(root.querySelector('[data-part="runs-table"]')?.textContent).toContain("1 of 3 runs");
      expect(buttonsIn(root, "Clear filters", "run-pane")).toHaveLength(1);
      expect(said.at(-1)).toEqual(["runs-filter", "1 run."]);
    });

    it('keeps filtering as the person types "run"', () => {
      const runner = row("w-runner", { title: "Runner check" });
      const { root } = show([support, runner]);
      for (const text of ["ru", "run", "runn"]) {
        type(root, text);
        expect(shownIds(root).column).toEqual([runner.id]);
      }
    });

    it("draws the chips in one shared row on the column's own ground", () => {
      const { root } = show([support, team]);
      const chips = root.querySelector('[data-part="runs-filter-chips"]');
      expect(chips?.querySelectorAll('[role="radiogroup"], fieldset')).toHaveLength(2);
      expect(chips?.firstElementChild?.className).toContain("*:contents");
      expect(blockClass(root, "runs-filter-text")).toContain("bg-surface ");
      expect(blockClass(root, "runs-filter-chips")).toContain("@min-[19rem]:sticky");
    });

    it("keeps the chips under the sticking text filter in a narrow column", () => {
      const { root } = show([support, team]);
      // Below 304px the chips scroll with the list; a z-index there would paint them over
      // "Search runs" (HAL-21441, the 208px column).
      const chipsClasses = blockClass(root, "runs-filter-chips").split(" ");
      expect(chipsClasses).not.toContain("z-(--layer-sticky)");
      expect(chipsClasses).toContain("@min-[19rem]:z-(--layer-sticky)");
    });

    it("sticks the text filter at every width, and the chips under it in a column 304px or wider", () => {
      const { root } = show([support, team]);
      const textClasses = blockClass(root, "runs-filter-text").split(" ");
      expect(textClasses).toEqual(expect.arrayContaining(["sticky", "top-0"]));
      const chipsClasses = blockClass(root, "runs-filter-chips").split(" ");
      expect(chipsClasses).toEqual(
        expect.arrayContaining(["@min-[19rem]:sticky", "@min-[19rem]:top-14"]),
      );
      expect(chipsClasses).not.toContain("sticky");
    });

    it("makes the list column the chips' container in two panes and in one", () => {
      for (const narrow of [false, true]) {
        const { root } = show([support, team], narrow);
        const column = root.querySelector('[data-part="list-column"]');
        expect(column?.className.split(" ")).toContain("@container");
        unmountAll();
      }
    });

    it("clears every filter from the column's no-match line and focuses the text filter", async () => {
      const { root } = show([support, nightly]);
      type(root, "zebra");
      expect(root.querySelector('[data-part="list-column"]')?.textContent).toContain(
        "No runs match these filters.",
      );
      await clickButton(root, "Clear filters", "list-column");
      expect(shownIds(root).column).toEqual([support.id, nightly.id]);
      expect(document.activeElement).toBe(textFilter(root));
      expect(textFilter(root).value).toBe("");
    });

    it("clears the text on Esc", () => {
      const { root } = show([support, nightly]);
      type(root, "support");
      act(() => {
        textFilter(root).dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(textFilter(root).value).toBe("");
    });

    it("draws no hairline at rest, nor while the head still sits under the summary", () => {
      const { root } = show([support, nightly]);
      expect(blockClass(root, "runs-filter-text")).not.toContain("border-b");
      scrollColumn(root, 20, 60);
      expect(blockClass(root, "runs-filter-text")).not.toContain("border-b");
    });

    it("draws the hairline under the text filter once rows pass under it in a narrow column", () => {
      const { root } = show([support, nightly]);
      scrollColumn(root, 120, 0);
      expect(blockClass(root, "runs-filter-text")).toContain("border-b border-border");
      expect(blockClass(root, "runs-filter-chips")).not.toContain("border-b");
    });

    it("draws it under the chips instead while they stick too", () => {
      const { root } = show([support, nightly]);
      const chips = root.querySelector('[data-part="runs-filter-chips"]');
      const style = window.getComputedStyle;
      vi.spyOn(window, "getComputedStyle").mockImplementation((element) =>
        element === chips ? ({ position: "sticky" } as CSSStyleDeclaration) : style(element),
      );
      scrollColumn(root, 120, 0);
      expect(blockClass(root, "runs-filter-chips")).toContain("border-b border-border");
      expect(blockClass(root, "runs-filter-text")).not.toContain("border-b");
    });

    it("shows the filters while the sources are still answering", () => {
      const { root } = show([], false, true);
      expect(root.querySelector('[data-part="runs-filter-text"]')).not.toBeNull();
    });

    it("shows no filters once every source has answered with no run at all", () => {
      const { root } = show([]);
      expect(root.querySelector('[data-part="runs-filter-text"]')).toBeNull();
    });
  });
});
