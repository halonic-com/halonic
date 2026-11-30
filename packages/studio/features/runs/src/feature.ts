import { sandboxStartCheckKey, shortRunId } from "@halonicjs/app";
import { escapeHidden } from "@halonicjs/std";
import { defineFeature } from "@halonicjs/studio-shell";
import {
  AllRunsService,
  InstructionTrustHostService,
  RunCanvasService,
  RunFileSaveService,
  RunFilesService,
  RunStartHostService,
  RunsSourceService,
  SampleHintService,
  VersionHistoryHostService,
} from "./api.ts";
import { folderName, WorkspaceRunsService, workspaceRunsFeed } from "./app/workspace-runs.ts";
import { searchWords } from "./home-words.ts";
import { listRows } from "./list/list-rows.ts";
import { findRuns } from "./list/run-search.ts";
import { RunNoticeClicksService } from "./notify/run-notice-open.ts";
import { runsRailEntry } from "./rail-entry.ts";
import { runFileKind, runFileOf } from "./run-view/run-file-ref.ts";
import { runFileWords } from "./run-view/run-file-words.ts";
import { runPageWords } from "./run-words.ts";
import { RunsList, RunsListService } from "./runs-list.ts";

/**
 * The Runs feature. It builds one {@link RunsList} per open workspace from the
 * runs the app provides (`RunsSourceService`), and adds the Runs place, whose
 * running dot in the sidebar reads that same list, and the `run` item kind,
 * one run per tab, and Home's Recent runs, whose heading counts the same
 * running runs, and the `run-file` item kind, a file a run saved read-only in its tab
 * (HAL-17831), and Home's Spend, the last six months of what the runs cost (HAL-8552). Ctrl K finds a run by its short id or its workflow's name (HAL-1301). A click on a run
 * notification opens the run, or Runs on the Failed group (HAL-18882).
 */
export const runsFeature = defineFeature({
  id: "runs",
  title: "Runs",
  needs: [RunsSourceService],
  wants: [
    AllRunsService,
    InstructionTrustHostService,
    // The canvas an open run shows on beside the list, from Workflows (runs.run-canvas).
    RunCanvasService,
    RunFileSaveService,
    RunFilesService,
    RunNoticeClicksService,
    RunStartHostService,
    SampleHintService,
    sandboxStartCheckKey,
    VersionHistoryHostService,
  ],
  provides: [RunsListService, WorkspaceRunsService],
  register(studio) {
    studio.rail.add(runsRailEntry);
    studio.services.provide(
      RunsListService,
      (services) => new RunsList(services.get(RunsSourceService)),
    );
    // The Runs page's list where the app provides no runs of its own (`runs.list-column`).
    studio.services.provide(WorkspaceRunsService, (services) => {
      const source = services.get(RunsSourceService);
      return workspaceRunsFeed(source, folderName(source.folder));
    });
    studio.places.add({
      id: "runs",
      view: "RunsPage",
      load: () => import("./ui/runs-page.tsx"),
      listColumn: { view: "RunsListColumn", load: () => import("./ui/runs-page.tsx") },
      signal: (context) => context.services.get(RunsListService).signal(),
      subscribeSignal: (context, listener) =>
        context.services.get(RunsListService).subscribe(listener),
    });
    // A click on a run notification opens the run here (`runs.run-notification-open`).
    studio.dialogs.add({
      id: "runs.notice-clicks",
      order: 90,
      view: "RunNoticeHost",
      load: () => import("./ui/run-notice-host.tsx"),
    });
    studio.home.addCard({
      id: "recent-runs",
      view: "RecentRunsCard",
      load: () => import("./ui/recent-runs-card.tsx"),
      signal: (context) => context.services.get(RunsListService).signal(),
      subscribeSignal: (context, listener) =>
        context.services.get(RunsListService).subscribe(listener),
    });
    studio.home.addCard({
      id: "spend",
      view: "SpendCard",
      load: () => import("./ui/spend-card.tsx"),
    });
    studio.search.addProvider({
      id: "runs",
      title: searchWords.title,
      order: 30,
      search: async (query, context) => {
        const list = context.services.get(RunsListService);
        if (!list.state.loaded) {
          await list.refresh();
          // A list that still isn't loaded failed: say so, so Ctrl K can note that it
          // couldn't search everything instead of showing "no results".
          if (!list.state.loaded) throw list.state.error;
        }
        return findRuns(listRows(list, new Date()), query).map((row) => {
          // The hub's name, as every other item's row shows it; its id when its file is gone.
          const hubName = list.source.hubName?.(row.hubId) ?? row.hubId;
          return {
            item: { kind: "run", hub: row.hubId, id: row.id },
            label: searchWords.label(row.shortId, row.workflow),
            detail: searchWords.detail(hubName),
            hubName,
            description: row.line,
          };
        });
      },
    });
    studio.itemKinds.add({
      kind: "run",
      label: "Run",
      icon: "runs",
      place: "runs",
      open: { view: "RunPage", load: () => import("./run-view/run-page.tsx") },
      // The run page says itself when a run isn't in the workspace any more (states R22),
      // so its tab stays open.
      tab: {
        describe: (item) => ({ label: runPageWords.title(shortRunId(item.id)) }),
        exists: () => true,
      },
    });
    studio.itemKinds.add({
      kind: runFileKind,
      label: runFileWords.kind,
      icon: "runs",
      place: "runs",
      open: { view: "RunFilePage", load: () => import("./run-view/run-file-page.tsx") },
      // The page says itself when the file's text is gone, so its tab stays open.
      tab: {
        describe: (item) => ({ label: escapeHidden(runFileOf(item.id).name) }),
        exists: () => true,
      },
    });
  },
});
