import {
  engineWordsOf,
  type PlaceListPageProps,
  type PlaceSlotProps,
} from "@halonicjs/studio-shell";
import { useCallback, useEffect, useMemo } from "react";
import {
  type PaneWays,
  paneContext,
  type RunItem,
  runOfOpenKey,
  runOpenKey,
} from "../app/runs-panes.ts";
import { runsFeedOf } from "../app/workspace-runs.ts";
import { RunTitleOnPhone } from "../run-view/run-layout.tsx";
import { RunPage } from "../run-view/run-page.tsx";
import { RunsAppView, RunsListColumnView } from "./runs-app-view.tsx";

/**
 * The Runs place's page (`runs.list-column`): the runs of every workspace and team where the app
 * provides them (`AllRunsService`), else the open workspace's own, with the open run beside them.
 * From 900px the window draws the list in its list column (`listInFrame`), so the page is the open
 * run, or the runs table while none is open. The window keeps the open run for the tab, and the
 * page names it to the shell, so the status bar follows it (`shell.page-item`).
 */
export function RunsPage(props: PlaceListPageProps) {
  const { context, listInFrame } = props;
  const { openItemInNewTab, setPageItem } = context;
  const { open, setOpen } = useOpenRunOf(props);
  useEffect(() => setPageItem?.(open ?? null), [open, setPageItem]);
  return (
    <RunsAppView
      feed={runsFeedOf(context.services)}
      engine={engineWordsOf(context)}
      open={open}
      setOpen={setOpen}
      listInFrame={listInFrame}
      announceState={(key, text) => context.announcer.announceState(key, text)}
      // The content pane draws the run's own page, a new one per run, with its title on a phone
      // too, where the top bar says "Runs".
      runPane={(item: RunItem, ways: PaneWays) => (
        <RunTitleOnPhone key={item.id}>
          <RunPage item={item} context={paneContext(context, ways)} />
        </RunTitleOnPhone>
      )}
      {...(openItemInNewTab === undefined ? {} : { openInNewTab: openItemInNewTab })}
    />
  );
}

/**
 * The Runs page's list in the window's list column (`runs.list-column`), from 900px: what a row
 * opens shows in the page beside it.
 */
export function RunsListColumn(props: PlaceSlotProps) {
  const { context } = props;
  const { openItemInNewTab } = context;
  const { open, setOpen } = useOpenRunOf(props);
  return (
    <RunsListColumnView
      feed={runsFeedOf(context.services)}
      engine={engineWordsOf(context)}
      open={open}
      setOpen={setOpen}
      {...(openItemInNewTab === undefined ? {} : { openInNewTab: openItemInNewTab })}
    />
  );
}

/**
 * The open run the window keeps for the tab, read back from its key. The run is a new object only
 * when the key changes, so the page names it to the shell once per run.
 */
function useOpenRunOf({ open, setOpen }: PlaceSlotProps) {
  const item = useMemo(() => runOfOpenKey(open), [open]);
  return {
    open: item,
    setOpen: useCallback(
      (next: RunItem | undefined) => setOpen(next === undefined ? undefined : runOpenKey(next)),
      [setOpen],
    ),
  };
}
