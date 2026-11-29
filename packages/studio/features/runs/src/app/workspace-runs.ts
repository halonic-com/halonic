import { AllRuns, type RunSource } from "@halonicjs/studio-services";
import { type ServiceKey, type ServiceLookup, serviceKey } from "@halonicjs/studio-shell";
import type { RunsSource } from "../api.ts";
import { type AllRunsFeed, AllRunsService } from "./all-runs-feed.ts";
import { type AllRunsRow, workflowAppRun } from "./source-rows.ts";

/**
 * The open workspace's runs, as the Runs app's list reads them, without its test runs. The app
 * adds the teams' sources to it where an agent host serves them (`runs.app-sources`).
 *
 * @param name - the workspace's name, which its rows say they run in
 */
export function workspaceRunSource(
  runs: RunsSource,
  name: string,
  now: () => Date = () => new Date(),
): RunSource<AllRunsRow> {
  return {
    id: `workspace:${runs.folder ?? name}`,
    name,
    read: async () => {
      const currency = runs.currency();
      const at = now();
      return (await runs.list()).flatMap((run) => {
        const routineId = run.summary.trigger?.routineId;
        const row = workflowAppRun(
          run,
          {
            workflow: runs.workflow(run.summary.hubId, run.summary.workflowId),
            routine: routineId === undefined ? undefined : runs.routine(routineId),
            currency,
            now: at,
          },
          name,
        );
        return row === undefined ? [] : [row];
      });
    },
  };
}

/**
 * The open workspace's runs alone, for a Studio whose app provides no `AllRunsService`. A run
 * that starts, changes or ends reads them again while the page listens.
 */
export function workspaceRunsFeed(runs: RunsSource, name: string): AllRunsFeed {
  const all = new AllRuns<AllRunsRow>(async () => [workspaceRunSource(runs, name)]);
  return {
    get state() {
      return all.state;
    },
    subscribe(listener) {
      const stopReading = all.subscribe(listener);
      const stopWatching = runs.subscribe(() => void all.refresh());
      return () => {
        stopWatching();
        stopReading();
      };
    },
    refresh: () => all.refresh(),
  };
}

/** The feature's own feed of the open workspace's runs, which `runsFeedOf` falls back to. */
export const WorkspaceRunsService: ServiceKey<AllRunsFeed> =
  serviceKey<AllRunsFeed>("runs.workspace-runs");

/**
 * The workspace's name for its rows where the app gives none: its folder's last part, or nothing
 * where the app names no folder either.
 */
export function folderName(folder: string | undefined): string {
  return folder?.split(/[\\/]/).findLast((part) => part !== "") ?? "";
}

/**
 * The runs the Runs page lists (`runs.list-column`): the app's, every workspace's and team's, where
 * it provides them, else the open workspace's own.
 */
export function runsFeedOf(services: ServiceLookup): AllRunsFeed {
  return services.find(AllRunsService) ?? services.get(WorkspaceRunsService);
}
