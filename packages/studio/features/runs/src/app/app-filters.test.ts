import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  appFilterChangeText,
  appStatusCounts,
  filterAppRuns,
  isFiltered,
  noAppFilters,
  noMatch,
  runPlaces,
} from "./app-filters.ts";
import type { AllRunsRow } from "./source-rows.ts";

function row(id: string, changes: Partial<AllRunsRow> = {}): AllRunsRow {
  return {
    id,
    phase: "succeeded",
    startedAt: "2026-11-25T08:00:00Z",
    lineage: id,
    cost: { kind: "none" },
    title: "Nightly report",
    line: "Finished",
    where: "Acme Ops",
    by: { kind: "workflow" },
    chip: { word: "Done", tone: "success" },
    label: `Run ${id}.`,
    item: { kind: "run", hub: "acme", id },
    notice: { startedByMe: false },
    ...changes,
  };
}

/** A team's run, which has no page to open. */
function teamRun(id: string, changes: Partial<AllRunsRow>): AllRunsRow {
  const { item: _page, ...run } = row(id, changes);
  return run;
}

const support = row("01jd8qsupport", { title: "Support reply" });
const nightly = row("01HZZZ7KQ2PM");
const failed = row("01mf3cfailed", {
  phase: "failed",
  item: { kind: "run", hub: "beta", id: "f" },
});
const team = teamRun("run-team-1", {
  phase: "running",
  title: "Ada · CTO",
  line: "ACME-7 Fix the login",
  where: "Paperclip · Acme",
  notice: { startedByMe: false, task: "ACME-7" },
});
const waiting = row("01np4dwaiting", { phase: "needs-you" });
const rows = [support, nightly, failed, team, waiting];

const ids = (shown: readonly AllRunsRow[]) => shown.map((each) => each.id);

verifies("runs.app-filters", () => {
  describe("filterAppRuns", () => {
    it("lets every run through with no filter on", () => {
      expect(ids(filterAppRuns(rows, noAppFilters))).toEqual(ids(rows));
    });

    it("matches what ran, in any case", () => {
      expect(ids(filterAppRuns(rows, { ...noAppFilters, text: "SUPPORT" }))).toEqual([support.id]);
    });

    it("matches the run's line, the task and the short id", () => {
      expect(ids(filterAppRuns(rows, { ...noAppFilters, text: "fix the" }))).toEqual([team.id]);
      expect(ids(filterAppRuns(rows, { ...noAppFilters, text: "acme-7" }))).toEqual([team.id]);
      expect(ids(filterAppRuns(rows, { ...noAppFilters, text: "#7kq2pm" }))).toEqual([nightly.id]);
    });

    it("shows the runs of one status, Failed taking every failed run", () => {
      expect(ids(filterAppRuns(rows, { ...noAppFilters, status: "failed" }))).toEqual([failed.id]);
      expect(ids(filterAppRuns(rows, { ...noAppFilters, status: "running" }))).toEqual([team.id]);
      expect(ids(filterAppRuns(rows, { ...noAppFilters, status: "needs-you" }))).toEqual([
        waiting.id,
      ]);
    });

    it("shows the runs of the picked place", () => {
      expect(ids(filterAppRuns(rows, { ...noAppFilters, place: "team:Paperclip · Acme" }))).toEqual(
        [team.id],
      );
      expect(ids(filterAppRuns(rows, { ...noAppFilters, place: "hub:beta" }))).toEqual([failed.id]);
    });
  });

  it("lists the places, the hubs by name and then the teams, once each", () => {
    expect(runPlaces(rows).map((place) => place.name)).toEqual([
      "acme",
      "beta",
      "Paperclip · Acme",
    ]);
  });

  it("counts Needs you and Running over the runs the text and place let through", () => {
    expect(appStatusCounts(rows, noAppFilters)).toEqual({ needsYou: 1, running: 1 });
    expect(appStatusCounts(rows, { ...noAppFilters, place: "hub:acme", status: "failed" })).toEqual(
      {
        needsYou: 1,
        running: 0,
      },
    );
  });

  it("says whether a filter is on, spaces alone not counting", () => {
    expect(isFiltered(noAppFilters)).toBe(false);
    expect(isFiltered({ ...noAppFilters, text: "  " })).toBe(false);
    expect(isFiltered({ ...noAppFilters, status: "running" })).toBe(true);
  });

  describe("noMatch", () => {
    it("offers Clear filters when text matches nothing", () => {
      expect(noMatch(rows, { ...noAppFilters, text: "zebra" })).toEqual({
        line: "No runs match these filters.",
        clear: true,
      });
    });

    it("says a status chip's own line when no run of its kind exists", () => {
      expect(noMatch([support], { ...noAppFilters, status: "failed" })).toEqual({
        line: "No failed runs.",
        clear: false,
      });
    });

    it("says nothing while runs show, or with no runs at all", () => {
      expect(noMatch(rows, noAppFilters)).toBeUndefined();
      expect(noMatch([], { ...noAppFilters, text: "zebra" })).toBeUndefined();
    });
  });

  it("reads how many runs show, or the line in their place", () => {
    expect(appFilterChangeText(rows, { ...noAppFilters, text: "support" })).toBe("1 run.");
    expect(appFilterChangeText([support], { ...noAppFilters, status: "running" })).toBe(
      "Nothing is running.",
    );
    expect(appFilterChangeText([], noAppFilters)).toBeUndefined();
  });
});
