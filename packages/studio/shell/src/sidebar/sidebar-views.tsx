import { TabList, TabPanel, useTabIds } from "@halonicjs/studio-kit";
import { useMemo, useState } from "react";
import type { SidebarViewContribution } from "../points/frame.ts";
import type { Registered } from "../points/point-store.ts";
import { LoadedView } from "../view-loading.tsx";
import type { WorkspaceContext } from "../workspace-context.ts";

/** The switch's first tab, which shows the places. */
export const studioTab = "studio";

/** What the sidebar below the switch shows: the places, or one feature's view. */
export interface SidebarViewsProps {
  /** The views features added, in order: `shell.contributions.sidebarViews.list()`. */
  readonly views: readonly Registered<SidebarViewContribution>[];
  /** The context for a view: `shell.services.contextFor(featureId, workspace)`. */
  readonly contextFor: (featureId: string) => WorkspaceContext;
  /** The Studio side: the places and the Settings row. */
  readonly places: React.ReactNode;
  /** The Settings row, kept under a view too. */
  readonly settings: React.ReactNode;
  /**
   * The active place's own list, which the Studio side shows in place of the places
   * (`shell.rail-frame`). It scrolls itself.
   */
  readonly list?: React.ReactNode;
  /** The picked tab, when the window keeps it (so a feature can ask for a view); else the switch keeps its own. */
  readonly selected?: string | undefined;
  /** Called with the tab the user picks, when the window keeps the picked tab. */
  readonly onSelect?: ((id: string) => void) | undefined;
}

/**
 * The switch between the Studio's places and the views features added, such as the file tree
 * (requirement `shell.sidebar-switch`). Without a view, only the places show and there is no switch.
 * The switch stays put; what it shows scrolls below it.
 *
 * @example
 * <SidebarViews views={contributions.sidebarViews.list()} contextFor={contextFor}
 *   places={<PlacesList … />} settings={<SettingsRow … />} />
 */
export function SidebarViews({
  views,
  contextFor,
  places,
  settings,
  list,
  ...props
}: SidebarViewsProps) {
  const ids = useTabIds();
  const [own, setOwn] = useState<string>(studioTab);
  const selected = props.selected ?? own;
  const setSelected = props.onSelect ?? setOwn;
  const tabs = useMemo(
    () => [
      { id: studioTab, label: "Studio" },
      ...views.map((view) => ({ id: view.id, label: view.label })),
    ],
    [views],
  );
  const studioSide = list ?? <SidebarScroll>{places}</SidebarScroll>;
  if (views.length === 0) return studioSide;
  const shown = views.find((view) => view.id === selected);
  return (
    <>
      <div className="shrink-0 ps-2 pt-2">
        <TabList
          label="Sidebar view"
          tabs={tabs}
          selected={shown?.id ?? studioTab}
          onSelect={setSelected}
          ids={ids}
        />
      </div>
      <TabPanel
        ids={ids}
        tabs={tabs}
        selected={shown?.id ?? studioTab}
        className="flex min-h-0 flex-1 flex-col"
      >
        {shown === undefined ? (
          studioSide
        ) : (
          <SidebarScroll>
            <SidebarView view={shown} context={contextFor(shown.featureId)} />
            {settings}
          </SidebarScroll>
        )}
      </TabPanel>
    </>
  );
}

/**
 * The part of the sidebar that scrolls, below the switch (`shell.sidebar-scroll`). It takes the
 * room the sidebar has left, and its own padding keeps the first and last rows' focus rings in view.
 */
function SidebarScroll({ children }: { readonly children: React.ReactNode }) {
  return (
    <div
      data-sidebar-scroll=""
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto py-2 ps-2"
    >
      {children}
    </div>
  );
}

function SidebarView({
  view,
  context,
}: {
  readonly view: Registered<SidebarViewContribution>;
  readonly context: WorkspaceContext;
}) {
  return (
    <LoadedView<{ readonly context: WorkspaceContext }>
      view={view}
      name={view.label}
      props={{ context }}
    />
  );
}
