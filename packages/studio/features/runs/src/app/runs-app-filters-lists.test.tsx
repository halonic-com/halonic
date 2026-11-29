// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { unmountAll } from "../test-support/render.tsx";
import {
  buttonsIn,
  clickButton,
  columnHeadings,
  pickStatus,
  row,
  show,
  shownIds,
  teamRun,
  textFilter,
  type,
} from "./filters.test-helper.tsx";

const popover = HTMLElement.prototype as unknown as Record<string, unknown>;
const popoverCalls = ["showPopover", "hidePopover", "togglePopover"];

beforeEach(() => {
  // jsdom has no popovers; the place chip's Menu is one, so these stand in for the browser's.
  for (const name of popoverCalls) popover[name] = () => undefined;
});

afterEach(() => {
  unmountAll();
  for (const name of popoverCalls) delete popover[name];
});

const support = row("w-support", { title: "Support reply", startedAt: "2026-11-25T09:00:00Z" });
const team = teamRun("a-team", {
  title: "Ada · CTO",
  line: "ACME-7 Fix the login",
  where: "Paperclip · Acme",
});

/** The status chips' words, each with its count when it shows one. */
function chipWords(root: HTMLElement) {
  return [...root.querySelectorAll('[role="radiogroup"] label')].map((label) => label.textContent);
}

verifies("runs.app-filters", () => {
  describe("what the filters show", () => {
    it("counts Needs you and Running over the runs the text leaves, and none at 0", () => {
      const waiting = row("w-waiting", { phase: "needs-you", title: "Refund check" });
      const going = row("w-going", { phase: "running", title: "Support digest" });
      const { root } = show([support, waiting, going]);
      expect(chipWords(root)).toEqual(["All", "Needs you1, 1 run", "Failed", "Running1, 1 run"]);
      type(root, "support");
      expect(chipWords(root)).toEqual(["All", "Needs you", "Failed", "Running1, 1 run"]);
    });

    it("picks a place from Runs in, and the chip then names it", async () => {
      const { root } = show([support, team]);
      await clickButton(root, "Runs in: Everywhere", "runs-filter-chips");
      const items = [...root.querySelectorAll('[role="menuitemradio"]')];
      expect(items.map((item) => item.textContent)).toEqual([
        "Everywhere",
        "acme",
        "Paperclip · Acme",
      ]);
      await act(async () => {
        items[2]?.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      });
      expect(shownIds(root)).toEqual({ column: [team.id], table: [team.id] });
      expect(buttonsIn(root, "Runs in: Paperclip · Acme", "runs-filter-chips")).toHaveLength(1);
    });

    it("keeps the groups under a text filter, so a failure made good stays under its day", () => {
      const failure = row("w-failure", {
        phase: "failed",
        line: "Failed at step Fetch",
        lineage: "acme/report",
        startedAt: "2026-11-25T07:00:00Z",
      });
      const success = row("w-success", { lineage: "acme/report" });
      const { root } = show([support, failure, success]);
      expect(columnHeadings(root)).toEqual(["Earlier today"]);
      type(root, "fetch");
      expect(shownIds(root).column).toEqual([failure.id]);
      expect(columnHeadings(root)).toEqual(["Earlier today"]);
    });

    it("puts a status chip's runs under their day, Failed with every failed run", () => {
      const failed = row("w-failed", { phase: "failed" });
      const { root } = show([support, failed]);
      pickStatus(root, "failed");
      expect(shownIds(root).column).toEqual([failed.id]);
      expect(columnHeadings(root)).toEqual(["Today"]);
    });

    it("says no match in the table's own empty state, with the header's one Clear filters", () => {
      const { root } = show([support, team]);
      type(root, "zebra");
      const table = root.querySelector('[data-part="runs-table"]')?.textContent ?? "";
      expect(table).toContain("0 of 2 runs");
      expect(table).toContain("No runs match these filters.");
      expect(table).not.toContain("No runs yet");
      expect(buttonsIn(root, "Clear filters", "run-pane")).toHaveLength(1);
    });

    it("clears every filter from the table's Clear filters and focuses the text filter", async () => {
      const { root } = show([support, team]);
      type(root, "zebra");
      await clickButton(root, "Clear filters", "run-pane");
      expect(shownIds(root)).toEqual({
        column: [support.id, team.id],
        table: [support.id, team.id],
      });
      expect(document.activeElement).toBe(textFilter(root));
      expect(textFilter(root).value).toBe("");
    });

    it("says a status chip's own line in the column and the table when it has no runs", () => {
      const { root } = show([support, team]);
      pickStatus(root, "failed");
      expect(root.querySelector('[data-part="list-column"]')?.textContent).toContain(
        "No failed runs.",
      );
      expect(root.querySelector('[data-part="runs-table"]')?.textContent).toContain(
        "No failed runs.",
      );
      expect(buttonsIn(root, "Clear filters", "list-column")).toHaveLength(0);
    });

    it("shows the place chip only while runs run in more than one place", () => {
      expect(show([support, team]).root.textContent).toContain("Everywhere");
      unmountAll();
      expect(show([support, row("w-other")]).root.textContent).not.toContain("Everywhere");
    });

    it("keeps the filters after Back to Runs in one pane", async () => {
      const { root } = show([support, row("w-other")], true);
      type(root, "support");
      act(() => root.querySelector<HTMLElement>(`[data-row-id="${support.id}"] td`)?.click());
      expect(root.textContent).toContain(`Run page ${support.id}`);
      expect(root.querySelector('[data-part="list-column"]')).toBeNull();
      await clickButton(root, "Back to Runs", "run-pane");
      expect(textFilter(root).value).toBe("support");
      expect(shownIds(root).column).toEqual([support.id]);
    });
  });
});
