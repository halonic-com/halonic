import { useTooltip, WAITING_LINE_AFTER_MS, waitedTime } from "@halonicjs/studio-kit";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { useEngineStarting } from "../engine/engine-line.tsx";
import type { EngineStarting } from "../engine/engine-starting.ts";
import { type StartView, startView, type WelcomeStart } from "../welcome/start-status.ts";
import { runsReadyWords } from "../welcome/welcome-start-words.ts";

/** Props for {@link RunsReadyItem}. */
export interface RunsReadyItemProps {
  /** Halonic's start, the same watch Welcome shows. */
  readonly start: WelcomeStart;
  /** Whether the shown workspace's engine still starts: the item hides while it does. */
  readonly engineStarting?: EngineStarting | undefined;
  /** Says "Runs and the assistant are ready." once the item goes. */
  readonly announcer: Announcer;
}

/**
 * The status bar's first item while the agent host still starts and the workspace is already open
 * (`shell.runs-ready-item`, HAL-21485): a still dot in the running colour, "Getting runs ready…"
 * and the time waited, the way the kit's waiting line shows a wait, from 2 s on. It is a Tab stop
 * with the kit's tooltip, which says that files work meanwhile on hover and on keyboard focus and
 * hides on Escape (HAL-22052); the tooltip also describes the item for a screen reader. It hides
 * while the frame's line says "Starting the engine…", so the two never show at once. When the start
 * is ready after the item showed, the announcer says "Runs and the assistant are ready." once; a
 * start that fails says nothing here,
 * because the workspace's own engine error says it.
 *
 * @example
 * <ShellFrame statusBar={<RunsReadyItem start={start} engineStarting={starting} announcer={announcer} />} …>
 */
export function RunsReadyItem({ start, engineStarting, announcer }: RunsReadyItemProps) {
  const view = useStartView(start);
  const engineStartingNow = useEngineStarting(engineStarting);
  const waitedMs = view.kind === "waiting" ? view.seconds * 1000 : 0;
  const shows = waitedMs >= WAITING_LINE_AFTER_MS && !engineStartingNow;
  useReadyAnnouncement(view, shows, announcer);
  const { anchor, trigger, popover } = useTooltip({ text: runsReadyWords.description });
  if (!shows) {
    return null;
  }
  return (
    <>
      <span
        {...anchor}
        {...trigger}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a Tab stop only so the keyboard can show its tooltip (WCAG 2.1.1)
        tabIndex={0}
        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xs focus-ring"
      >
        <span aria-hidden="true" className="flex h-5 shrink-0 items-center">
          <span className="size-1.5 rounded-full bg-running forced-color-adjust-none forced-colors:bg-[CanvasText]" />
        </span>
        <span>{runsReadyWords.gettingReady}</span>
        <span className="text-fg-muted tabular-nums">{waitedTime(waitedMs)}</span>
      </span>
      {popover}
    </>
  );
}

/** The start as the item reads it, kept up to date with every answer of the window. */
function useStartView(start: WelcomeStart): StartView {
  const subscribe = useCallback((onChange: () => void) => start.subscribe(onChange), [start]);
  const report = useSyncExternalStore(subscribe, () => start.report);
  return startView(report);
}

/** Says "Runs and the assistant are ready." once when the start is ready after the item showed. */
function useReadyAnnouncement(view: StartView, shows: boolean, announcer: Announcer): void {
  const shown = useRef(false);
  useEffect(() => {
    if (shows) {
      shown.current = true;
    } else if (view.kind === "ready" && shown.current) {
      shown.current = false;
      announcer.announce(runsReadyWords.ready);
    } else if (view.kind === "failed") {
      shown.current = false;
    }
  }, [shows, view.kind, announcer]);
}
