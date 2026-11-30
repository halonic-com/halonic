import type { ReactNode } from "react";
import type { EngineStarting } from "../engine/engine-starting.ts";
import { useStudioHost } from "../engine/studio-host-context.ts";
import type { ResourceWatch } from "../resources/resource-watch.ts";
import type { Shell } from "../shell.ts";
import { RunsReadyItem } from "../start/runs-ready-item.tsx";
import type { WelcomeStart } from "../welcome/start-status.ts";
import { DesktopResourceItem } from "./desktop-resource-item.tsx";

/** Props for {@link StudioStatusBar}: the Studio window's own, and what it reads of the workspace. */
export interface StudioStatusBarProps {
  /** The window's shell, for its announcer. */
  readonly shell: Pick<Shell, "announcer">;
  /** The items features added, as `StatusBarItems` draws them. */
  readonly items: ReactNode;
  readonly resources?: ResourceWatch | undefined;
  readonly start?: WelcomeStart | undefined;
  /** Whether the shown workspace's engine still starts. */
  readonly engineStarting?: EngineStarting | undefined;
}

/**
 * The Studio window's status bar items, left to right: "Getting runs ready…" while the agent host
 * still starts (HAL-21485), the items features added, then Halonic's memory and free disk space.
 * The desktop app's own two items show only there, and only when it passed their watch.
 *
 * @example
 * <StudioStatusBar {...props} items={<StatusBarItems … />} engineStarting={workspace.engineStarting} />
 */
export function StudioStatusBar({
  shell,
  items,
  resources,
  start,
  engineStarting,
}: StudioStatusBarProps) {
  const host = useStudioHost();
  return (
    <>
      {host === "desktop-app" && start !== undefined ? (
        <RunsReadyItem start={start} engineStarting={engineStarting} announcer={shell.announcer} />
      ) : null}
      {items}
      <DesktopResourceItem host={host} resources={resources} />
    </>
  );
}
