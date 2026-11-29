// Runs, a page and the presses the Runs app's filters tests share (`runs.app-filters`).

import { NarrowProvider } from "@halonicjs/studio-kit";
import { engineWordsOf } from "@halonicjs/studio-shell";
import { act } from "react";
import { render } from "../test-support/render.tsx";
import { RunsAppView } from "../ui/runs-app-view.tsx";
import type { AllRunsFeed, AllRunsFeedState } from "./all-runs-feed.ts";
import type { AllRunsRow } from "./source-rows.ts";

/** The page's clock: 11:00 in Madrid. */
export const now = new Date("2026-11-25T10:00:00Z");

/** A workspace's run of Nightly report in the hub "acme", ended at 09:00 Madrid, with `changes`. */
export function row(id: string, changes: Partial<AllRunsRow> = {}): AllRunsRow {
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
export function teamRun(id: string, changes: Partial<AllRunsRow>): AllRunsRow {
  const { item: _page, ...run } = row(id, changes);
  return run;
}

function feedOf(changes: Partial<AllRunsFeedState>): AllRunsFeed {
  const state = { rows: [], failures: [], loaded: true, error: undefined, ...changes };
  return { state, subscribe: () => () => undefined, refresh: async () => undefined };
}

/**
 * Shows the Runs page with `rows`, in two panes or, `narrow`, one, once every source has answered
 * or, `loading`, while some still hasn't.
 */
export function show(rows: readonly AllRunsRow[], narrow = false, loading = false) {
  // What the page read, as `[key, text]`, in order.
  const said: [string, string][] = [];
  const announceState = (key: string, text: string) => said.push([key, text]);
  const root = render(
    <NarrowProvider narrow={narrow}>
      <RunsAppView
        feed={feedOf({ rows, loaded: !loading })}
        engine={engineWordsOf({})}
        runPane={(item) => <p>{`Run page ${item.id}`}</p>}
        now={() => now}
        timeZone="Europe/Madrid"
        announceState={announceState}
      />
    </NarrowProvider>,
  );
  return { root, said };
}

/** The text filter, "Search runs". */
export function textFilter(root: HTMLElement): HTMLInputElement {
  const input = root.querySelector<HTMLInputElement>('input[aria-label="Search runs"]');
  if (input === null) throw new Error("No text filter");
  return input;
}

/** Types `value` in the text filter, as React reads typing. */
export function type(root: HTMLElement, value: string) {
  const input = textFilter(root);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Picks a status chip by its value. */
export function pickStatus(root: HTMLElement, value: string) {
  const chip = root.querySelector<HTMLInputElement>(`[role="radiogroup"] input[value="${value}"]`);
  if (chip === null) throw new Error(`No status chip ${value}`);
  act(() => chip.click());
}

/** The ids of the rows in the list column and in the table. */
export function shownIds(root: HTMLElement) {
  const idsIn = (part: string) =>
    [...root.querySelectorAll(`[data-part="${part}"] [data-row-id]`)].map((each) =>
      each.getAttribute("data-row-id"),
    );
  return { column: idsIn("list-column"), table: idsIn("runs-table") };
}

/** The list column's group headings, in order. */
export function columnHeadings(root: HTMLElement) {
  return [...root.querySelectorAll('[data-part="list-column"] h2')].map(
    (heading) => heading.textContent,
  );
}

/** The buttons named `name` in the part `within`. */
export function buttonsIn(root: HTMLElement, name: string, within: string) {
  const buttons = root.querySelectorAll<HTMLButtonElement>(`[data-part="${within}"] button`);
  return [...buttons].filter(
    (each) => each.textContent === name || each.getAttribute("aria-label") === name,
  );
}

/** Clicks the one button named `name` in the part `within`. */
export async function clickButton(root: HTMLElement, name: string, within: string) {
  const [button] = buttonsIn(root, name, within);
  if (button === undefined) throw new Error(`No ${name} in ${within}`);
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
}
