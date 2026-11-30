// @vitest-environment jsdom

import {
  createShell,
  type PlaceViewProps,
  type ServiceKey,
  type ServiceTarget,
} from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunsSourceService } from "../api.ts";
import { type AllRunsFeed, AllRunsService } from "../app/all-runs-feed.ts";
import { clickButton, textFilter, type } from "../app/filters.test-helper.tsx";
import { WorkspaceRunsService, workspaceRunsFeed } from "../app/workspace-runs.ts";
import { runsFeature } from "../feature.ts";
import { RunsList, RunsListService } from "../runs-list.ts";
import { fakeSource } from "../source.test-helper.ts";
import { summaryWith } from "../summary.test-helper.ts";
import { unmountAll } from "../test-support/render.tsx";
import { runsWindowOf } from "./runs-window.test-helper.tsx";

afterEach(unmountAll);

const done = summaryWith({
  id: "run_a_7k2m9p",
  status: "completed",
  endedAt: "2026-11-09T09:50:00.000Z",
});

/**
 * A context whose app provides `appFeed` as `AllRunsService`, or none, as without an agent host.
 * With `readFails`, reading the workspace's runs fails, as while its engine isn't answering.
 */
async function contextWith(appFeed: AllRunsFeed | undefined, readFails = false) {
  const { source, fail } = fakeSource([done]);
  if (readFails) fail(new Error("The engine isn't answering"));
  const list = new RunsList(source);
  await act(() => list.refresh());
  const workspace = workspaceRunsFeed(source, "acme-ops");
  const services = {
    find: (key: unknown) => (key === AllRunsService ? appFeed : undefined),
    get: (key: unknown) => {
      if (key === RunsListService) return list;
      if (key === WorkspaceRunsService) return workspace;
      return undefined;
    },
  };
  const announcer = { announce: vi.fn(), announceState: vi.fn() };
  const context = { services, openItem: vi.fn(), announcer };
  return { context: context as unknown as PlaceViewProps["context"], workspace };
}

/** The services of one open workspace, as the app keeps them. */
class WorkspaceServices implements ServiceTarget {
  readonly #services = new Map<string, unknown>();
  provide<Service>(key: ServiceKey<Service>, service: Service): void {
    this.#services.set(key.name, service);
  }
  get<Service>(key: ServiceKey<Service>): Service {
    return this.#services.get(key.name) as Service;
  }
  has(key: ServiceKey<unknown>): boolean {
    return this.#services.has(key.name);
  }
}

function rowCell(where: HTMLElement, id: string): HTMLElement | null {
  return where.querySelector<HTMLElement>(`[data-row-id="${id}"] td`);
}

/** The ✕ at the right of the open run's title in the content pane. */
function closeButton(page: HTMLElement): HTMLButtonElement | null {
  return page.querySelector<HTMLButtonElement>(
    '[data-part="run-pane"] header button[aria-label="Close the run"]',
  );
}

verifies("runs.list-column", () => {
  it("adds the Runs place with its list column, its own runs feed and a running dot", async () => {
    const shell = createShell({ features: [runsFeature], hostServices: [RunsSourceService] });
    const fake = fakeSource([done]);
    const workspace = new WorkspaceServices();
    workspace.provide(RunsSourceService, fake.source);
    shell.services.instantiate(workspace);
    const place = shell.contributions.places.list().find((added) => added.id === "runs");
    const context = shell.services.contextFor("runs", workspace);
    await workspace.get(RunsListService).refresh();
    expect(place?.signal?.(context)).toBeUndefined();

    const listener = vi.fn();
    const stop = place?.subscribeSignal?.(context, listener);
    const running = summaryWith({ id: "run_b_01jd8q", state: "draft" });
    await act(async () => fake.change([running, done]));
    expect(listener).toHaveBeenCalled();
    expect(place?.signal?.(context)).toEqual({ mark: "running", value: 1, spoken: "1 running" });
    stop?.();
    expect(await place?.load()).toHaveProperty("RunsPage");
    expect(await place?.listColumn?.load()).toHaveProperty("RunsListColumn");
    const feed = workspace.get(WorkspaceRunsService);
    await feed.refresh();
    // Both started at the same minute, so their order is the source's.
    expect(new Set(feed.state.rows.map((row) => row.id))).toEqual(new Set([running.id, done.id]));
  });

  describe("the Runs page in a window 900px wide or wider", () => {
    it("leaves the list to the window's list column and shows the runs table beside it", async () => {
      const { context, workspace } = await contextWith(undefined);
      const { listColumn, page, root } = runsWindowOf({ context });
      await act(() => workspace.refresh());

      expect(root.querySelectorAll('[data-part="list-column"]')).toHaveLength(0);
      expect(listColumn.querySelector('[data-part="runs-list"]')).not.toBeNull();
      expect(rowCell(listColumn, done.id)).not.toBeNull();
      expect(page.querySelector('[data-part="run-pane"] [data-part="runs-table"]')).not.toBeNull();
      // The list's heading went with it, so the page keeps one for screen readers (HAL-11189).
      expect(page.querySelector("h1.sr-only")?.textContent).toBe("Runs");
    });

    it("lists the workspace's runs without an agent host, and a row opens its run in the pane", async () => {
      const { context, workspace } = await contextWith(undefined);
      const { listColumn, page } = runsWindowOf({ context });
      await act(() => workspace.refresh());
      expect(listColumn.textContent).toContain("acme-ops");

      await act(async () => rowCell(listColumn, done.id)?.click());

      expect(page.querySelector('[data-part="runs-table"]')).toBeNull();
      expect(page.querySelector('[data-part="run-pane"] h1')?.textContent).toBe("Run 7k2m9p");
      const current = listColumn.querySelector("[aria-current]")?.closest("[data-row-id]");
      expect(current?.getAttribute("data-row-id")).toBe(done.id);
    });

    it("closes the open run with the header's close button, and the table is back (HAL-21875)", async () => {
      const { context, workspace } = await contextWith(undefined);
      const { listColumn, page } = runsWindowOf({ context });
      await act(() => workspace.refresh());
      await act(async () => rowCell(listColumn, done.id)?.click());

      const close = closeButton(page);
      // The ✕ ends the run's header.
      expect(close?.parentElement?.lastElementChild).toBe(close);
      await act(async () => close?.click());

      expect(page.querySelector('[data-part="run-pane"] [data-part="runs-table"]')).not.toBeNull();
      expect(rowCell(page, done.id)).not.toBeNull();
      // The list's row, not the table's, which has the same id.
      expect(listColumn.contains(document.activeElement)).toBe(true);
      expect(document.activeElement?.closest("[data-row-id]")?.getAttribute("data-row-id")).toBe(
        done.id,
      );
    });

    it("closes a kept run whose page couldn't load it with the same close button", async () => {
      const { context } = await contextWith(undefined, true);
      const { page } = runsWindowOf({ context, kept: `acme-ops/${done.id}` });
      expect(page.textContent).toContain("Couldn't load run");

      await act(async () => closeButton(page)?.click());

      expect(page.querySelector('[data-part="run-pane"] [data-part="runs-table"]')).not.toBeNull();
    });

    it("lists the app's runs where it provides them", async () => {
      const appFeed: AllRunsFeed = {
        state: { rows: [], failures: [], loaded: true, error: undefined },
        subscribe: () => () => undefined,
        refresh: async () => undefined,
      };
      const { context } = await contextWith(appFeed);
      const { page } = runsWindowOf({ context });

      expect(page.textContent).toContain("No runs yet");
    });
  });

  describe("the Runs page under 900px", () => {
    it("draws the list itself, one pane at a time", async () => {
      const { context, workspace } = await contextWith(undefined);
      const { listColumn, page } = runsWindowOf({ context, wide: false });
      await act(() => workspace.refresh());

      expect(listColumn.childElementCount).toBe(0);
      expect(rowCell(page, done.id)).not.toBeNull();
      expect(page.querySelector('[data-part="run-pane"]')).toBeNull();
    });

    it("gives an open run Back to Runs and no close button", async () => {
      const { context, workspace } = await contextWith(undefined);
      const { page } = runsWindowOf({ context, wide: false });
      await act(() => workspace.refresh());
      await act(async () => rowCell(page, done.id)?.click());

      expect(page.textContent).toContain("Back to Runs");
      expect(page.querySelector('[aria-label="Close the run"]')).toBeNull();
    });
  });
});

verifies("runs.app-filters", () => {
  it("filters the window's list column and the page's table together, and clears both", async () => {
    const { context, workspace } = await contextWith(undefined);
    const { listColumn, page } = runsWindowOf({ context });
    await act(() => workspace.refresh());
    // The list is the column's scroll area, so its head sticks and its hairline follows it.
    const list = listColumn.querySelector('[data-part="runs-list"]');
    expect(list?.hasAttribute("data-list-scroll")).toBe(true);
    expect(list?.classList.contains("@container")).toBe(true);
    // The head is on the column's frame colour, not a block of `surface` (HAL-21875).
    for (const part of ["runs-filter-text", "runs-filter-chips"]) {
      const classes = listColumn.querySelector(`[data-part="${part}"]`)?.classList;
      expect(classes?.contains("bg-app-frame")).toBe(true);
      expect(classes?.contains("bg-surface")).toBe(false);
    }

    type(listColumn, "nothing runs like this");

    expect(rowCell(listColumn, done.id)).toBeNull();
    expect(listColumn.textContent).toContain("No runs match these filters.");
    expect(rowCell(page, done.id)).toBeNull();
    expect(page.textContent).toContain("0 of 1 runs");

    await clickButton(page, "Clear filters", "run-pane");

    expect(rowCell(listColumn, done.id)).not.toBeNull();
    expect(rowCell(page, done.id)).not.toBeNull();
    expect(document.activeElement).toBe(textFilter(listColumn));
  });
});
