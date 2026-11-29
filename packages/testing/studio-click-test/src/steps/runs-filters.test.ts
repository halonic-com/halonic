import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { runsPlaceText } from "../place-words.ts";
import {
  filterAndClear,
  runsFilterParts,
  runsFilters,
  runsFilterText,
  unmatchedText,
} from "./runs-filters.ts";

const repo = new URL("../../../../../", import.meta.url);

/** How the fake Runs answers the step. */
interface FakeRuns {
  /** Rows before the step types. */
  readonly rows?: number;
  /** Rows the typed text leaves. */
  readonly afterTyping?: number;
  /** Whether the column's no-match line shows after typing; by default while no row is left. */
  readonly line?: boolean;
  /** Whether Clear filters shows after typing. */
  readonly clear?: boolean;
  /** Rows Clear filters brings back; all of them by default. */
  readonly afterClear?: number;
}

/** Draws Runs with its rows and text filter, answering typing and Clear filters as `runs` says. */
function drawRuns(studio: FakeStudio, runs: FakeRuns = {}) {
  const { rows = 2, afterTyping = 0, clear = true } = runs;
  studio.elements.set(runsFilterParts.textFilter, 1);
  studio.elements.set(runsFilterParts.rows, rows);
  studio.onType.set(runsFilterParts.textFilter, () => {
    studio.elements.set(runsFilterParts.rows, afterTyping);
    if (runs.line ?? afterTyping === 0) studio.elements.set(runsFilterParts.noMatch, 1);
    if (!clear) return;
    button(studio, "main", runsFilterText.clear.text, () =>
      studio.elements.set(runsFilterParts.rows, runs.afterClear ?? rows),
    );
  });
}

verifies("studio-click-test.runs-filters", () => {
  it("reads the filters in the window's list column, where a wide window draws the Runs list", () => {
    for (const xpath of Object.values(runsFilterParts)) {
      expect(xpath.startsWith("//*[@data-place-list]//*[@data-part='runs-list']")).toBe(true);
    }
  });

  describe("filterAndClear", () => {
    it("passes when unknown text leaves no run and Clear filters brings them back", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio);
      await expect(filterAndClear(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([unmatchedText]);
      expect(studio.clicks).toEqual([runsFilterText.clear.text]);
    });

    it("fails as NO_RUNS_FILTERS when Runs shows no text filter", async () => {
      const studio = fakeStudio("Runs");
      await expect(filterAndClear(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_RUNS_FILTERS",
      });
    });

    it("fails as NO_RUNS when the list has no row to filter", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { rows: 0 });
      await expect(filterAndClear(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_RUNS",
      });
    });

    it("fails as FILTER_KEEPS_RUNS when the text leaves rows and no line, naming how many", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { afterTyping: 1 });
      await expect(filterAndClear(studio.context)).resolves.toEqual({
        passed: false,
        code: "FILTER_KEEPS_RUNS",
        note: `"${unmatchedText}" leaves 1 of 2 rows, and the list doesn't say "No runs match these filters.".`,
      });
    });

    it("fails as FILTER_KEEPS_RUNS when the text leaves no row but the column says no line", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { line: false });
      await expect(filterAndClear(studio.context)).resolves.toEqual({
        passed: false,
        code: "FILTER_KEEPS_RUNS",
        note: `"${unmatchedText}" leaves 0 of 2 rows, and the list doesn't say "No runs match these filters.".`,
      });
    });

    it("fails as FILTER_KEEPS_RUNS when the line shows but a row stays", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { afterTyping: 1, line: true });
      await expect(filterAndClear(studio.context)).resolves.toEqual({
        passed: false,
        code: "FILTER_KEEPS_RUNS",
        note: `"${unmatchedText}" leaves 1 of 2 rows.`,
      });
    });

    it("fails as CLEAR_FILTERS_LEAVES_RUNS_OUT when Clear filters never shows", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { clear: false });
      await expect(filterAndClear(studio.context)).resolves.toEqual({
        passed: false,
        code: "CLEAR_FILTERS_LEAVES_RUNS_OUT",
        note: 'The list shows no "Clear filters" under its no-match line.',
      });
    });

    it("fails as CLEAR_FILTERS_LEAVES_RUNS_OUT when Clear filters doesn't bring every row back", async () => {
      const studio = fakeStudio("Runs");
      drawRuns(studio, { afterClear: 1 });
      await expect(filterAndClear(studio.context)).resolves.toEqual({
        passed: false,
        code: "CLEAR_FILTERS_LEAVES_RUNS_OUT",
        note: 'After "Clear filters" the list shows 1 of 2 rows.',
      });
    });
  });

  it("opens Runs in a wide window, then gives the size back", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", runsPlaceText.text, () => drawRuns(studio));
    await expect(runsFilters.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("needs the wait card step, whose run it filters", () => {
    expect(runsFilters.needs).toEqual(["wait-card"]);
  });

  it("fails as NO_RUNS_PLACE when Places has no Runs", async () => {
    const studio = fakeStudio("Acme");
    await expect(runsFilters.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS_PLACE",
    });
  });

  it.each(Object.values(runsFilterText))("$text is still in $file", async ({ text, file }) => {
    expect(await readFile(new URL(file, repo), "utf8")).toContain(text);
  });
});
