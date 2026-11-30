import { useTooltip, WAITING_LINE_AFTER_MS, waitedTime } from "@halonicjs/studio-kit";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import type { Announcer } from "../announcer/announcer.ts";
import { useEngineStarting } from "../engine/engine-line.tsx";
import type { EngineStarting } from "../engine/engine-starting.ts";
import { useRefocusWhenGone, useTellWhenGoneWithFocus } from "../focus/refocus-when-gone.ts";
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
 * hides on Escape (HAL-22052); the tooltip also describes the item for a screen reader. If it goes
 * while it holds the focus, the focus moves to the status bar's first control, or else the page's
 * first, never to the page itself. It hides while the frame's line says "Starting the engine…", so
 * the two never show at once. When the start is ready after the item showed, the announcer says
 * "Runs and the assistant are ready." once; a start that fails says nothing here, because the
 * workspace's own engine error says it.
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
  // The element the item sat in, kept for after the item went: the status bar in the Studio.
  const place = useRef<HTMLElement | null>(null);
  const goneWithFocus = useRefocusWhenGone(() => firstControlNear(place.current)?.focus());
  if (!shows) {
    return null;
  }
  return <GettingReadyLine waitedMs={waitedMs} place={place} onGoneWithFocus={goneWithFocus} />;
}

/** The item's own line, drawn only while it shows, so its going is this component's unmount. */
function GettingReadyLine(props: {
  readonly waitedMs: number;
  readonly place: RefObject<HTMLElement | null>;
  readonly onGoneWithFocus: () => void;
}) {
  const { anchor, trigger, popover } = useTooltip({ text: runsReadyWords.description });
  const line = useRef<HTMLSpanElement>(null);
  const { place } = props;
  useLayoutEffect(() => {
    place.current = line.current?.parentElement ?? null;
  }, [place]);
  useTellWhenGoneWithFocus(line, props.onGoneWithFocus);
  return (
    <>
      <span
        {...anchor}
        {...trigger}
        ref={(element) => {
          line.current = element;
          anchor.ref(element);
        }}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a Tab stop only so the keyboard can show its tooltip (WCAG 2.1.1)
        tabIndex={0}
        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xs focus-ring"
      >
        <span aria-hidden="true" className="flex h-5 shrink-0 items-center">
          <span className="size-1.5 rounded-full bg-running forced-color-adjust-none forced-colors:bg-[CanvasText]" />
        </span>
        <span>{runsReadyWords.gettingReady}</span>
        <span className="text-fg-muted tabular-nums">{waitedTime(props.waitedMs)}</span>
      </span>
      {popover}
    </>
  );
}

const focusable = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** The first control in `place`, or else in the page's main area. */
function firstControlNear(place: HTMLElement | null): HTMLElement | null {
  return (
    place?.querySelector<HTMLElement>(focusable) ??
    document.querySelector<HTMLElement>(`main :is(${focusable})`)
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
