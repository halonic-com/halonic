// Which runs the Runs app shows under its filters (`runs.app-filters`; design D2 on HAL-21412,
// option A): the text filter, the status chips and where the runs run. Pure, so the list column
// and the runs table draw the same answer.

import { shortRunId } from "@halonicjs/app";
import { searchedWords } from "../list/run-search.ts";
import { pageWords } from "../run-words.ts";
import type { AllRunsRow } from "./source-rows.ts";

/** The status chips, one choice, in the app's own group words: All, Needs you, Failed, Running. */
export type AppStatus = "all" | "needs-you" | "failed" | "running";

/** The filters the Runs app's list and table are under. */
export interface AppFilters {
  /** What the text filter holds, as typed. */
  readonly text: string;
  readonly status: AppStatus;
  /** The picked place's {@link RunPlace.id}, or `undefined` for everywhere. */
  readonly place: string | undefined;
}

/** The filters a Runs page starts with: no text, All, everywhere. */
export const noAppFilters: AppFilters = { text: "", status: "all", place: undefined };

/**
 * The filters' words (design D2 and Noah's frames on HAL-21424). "Search runs", "Everywhere",
 * "Runs in" and the "12 of 240 runs" line are design's picks, with the board on HAL-21429.
 */
export const appFilterWords = {
  text: "Search runs",
  status: "Show",
  statusChips: { all: "All", "needs-you": "Needs you", failed: "Failed", running: "Running" },
  place: "Runs in",
  everywhere: "Everywhere",
  places: "Where it runs",
  noMatch: "No runs match these filters.",
  clear: "Clear filters",
  shownOf: (shown: number, total: number) =>
    `${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} runs`,
  /** A status chip with none of its runs (T8 1.4's lines). */
  statusEmpty: {
    "needs-you": "Nothing is waiting for you.",
    failed: "No failed runs.",
    running: "Nothing is running.",
  },
} as const;

/** Where a run runs: one of the workspace's hubs, or a connected team. */
export interface RunPlace {
  /** Unique across hubs and teams. */
  readonly id: string;
  /** The hub's id, or the team's name, such as "Paperclip · Acme". */
  readonly name: string;
  readonly kind: "hub" | "team";
}

/** The place of a row: a workspace run's hub, else the team it came from. */
export function placeOf(row: AllRunsRow): RunPlace {
  if (row.item !== undefined) {
    return { id: `hub:${row.item.hub}`, name: row.item.hub, kind: "hub" };
  }
  return { id: `team:${row.where}`, name: row.where, kind: "team" };
}

/** Every place the rows run in, once each: the hubs by name, then the teams by name. */
export function runPlaces(rows: readonly AllRunsRow[]): RunPlace[] {
  const places = new Map<string, RunPlace>();
  for (const row of rows) {
    const place = placeOf(row);
    places.set(place.id, place);
  }
  return [...places.values()].sort(
    (left, right) =>
      Number(left.kind === "team") - Number(right.kind === "team") ||
      left.name.localeCompare(right.name),
  );
}

function matchesStatus(row: AllRunsRow, status: AppStatus): boolean {
  // Failed is every failed run, opened or not: unlike the Failed group, the person asked for them.
  return status === "all" || row.phase === status;
}

/**
 * Whether what ran, the run's line or the task holds the text, in any case, or the short id holds
 * it without a leading "run" or "#", as Ctrl K reads an id ("Run 01JD8Q"). The id alone drops
 * them, so typing "run" still filters by what ran.
 */
function matchesText(row: AllRunsRow, text: string): boolean {
  const words = text.trim().toLowerCase();
  if (words === "") return true;
  if (
    [row.title, row.line, row.notice.task ?? ""].some((field) =>
      field.toLowerCase().includes(words),
    )
  ) {
    return true;
  }
  const id = searchedWords(text);
  return id !== "" && shortRunId(row.id).toLowerCase().includes(id);
}

function matchesPlace(row: AllRunsRow, place: string | undefined): boolean {
  return place === undefined || placeOf(row).id === place;
}

/** The rows the filters let through, in the order given. */
export function filterAppRuns(rows: readonly AllRunsRow[], filters: AppFilters): AllRunsRow[] {
  return rows.filter(
    (row) =>
      matchesPlace(row, filters.place) &&
      matchesText(row, filters.text) &&
      matchesStatus(row, filters.status),
  );
}

/** The counts on the Needs you and Running chips, over the runs the text and place let through. */
export function appStatusCounts(
  rows: readonly AllRunsRow[],
  filters: AppFilters,
): { needsYou: number; running: number } {
  const shown = filterAppRuns(rows, { ...filters, status: "all" });
  return {
    needsYou: shown.filter((row) => row.phase === "needs-you").length,
    running: shown.filter((row) => row.phase === "running").length,
  };
}

/** Whether any filter is on. */
export function isFiltered(filters: AppFilters): boolean {
  return filters.text.trim() !== "" || filters.status !== "all" || filters.place !== undefined;
}

/** The line in place of the rows, and whether it offers **Clear filters**. */
export interface NoMatch {
  readonly line: string;
  readonly clear: boolean;
}

/**
 * What stands in for the rows when the filters leave none, or `undefined` while they leave some or
 * there are no runs at all, where no filter shows. A status chip none of whose runs exist anywhere
 * says its own line, with All beside it; anything else is "No runs match these filters." with
 * **Clear filters**.
 */
export function noMatch(rows: readonly AllRunsRow[], filters: AppFilters): NoMatch | undefined {
  if (rows.length === 0 || filterAppRuns(rows, filters).length > 0) return undefined;
  if (filters.status !== "all" && !rows.some((row) => matchesStatus(row, filters.status))) {
    return { line: appFilterWords.statusEmpty[filters.status], clear: false };
  }
  return { line: appFilterWords.noMatch, clear: true };
}

/**
 * What the page reads once a filter change settles: how many runs are left, or the line that
 * stands in for them. `undefined` with no runs at all, where there are no filters to change.
 */
export function appFilterChangeText(
  rows: readonly AllRunsRow[],
  filters: AppFilters,
): string | undefined {
  if (rows.length === 0) return undefined;
  return noMatch(rows, filters)?.line ?? pageWords.shown(filterAppRuns(rows, filters).length);
}
