import { Button, CloseIcon, leave } from "@halonicjs/studio-kit";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { activityWords } from "../activity-words.ts";
import { BackToChannel, useChannelFocus } from "./activity-channel.tsx";
import { arriveFromEnd } from "./activity-motion.ts";
import { BackToActivity } from "./activity-steps.tsx";
import { reportMotion, useFadeIn } from "./load-states.tsx";

/** The panel's ID, for the chat header button's `aria-controls`. */
export const activityPanelId = "messenger-activity";

/**
 * The id of the control that closes the panel: a place's **‹ Chief** or the kit's **×**, whichever
 * shows. It takes the focus as a sheet or a place opens, and **Ctrl+I** closes through it. A narrow
 * window's channel agent view has neither: **‹ Channel** leads its header and takes the focus.
 */
export const panelCloseId = `${activityPanelId}-close`;

/** The panel title's id: **Show activity** puts the focus there when nothing in the panel has it. */
export const activityTitleId = `${activityPanelId}-title`;

/**
 * Where the panel shows (HAL-18558 section 3): `beside` the chat on a wide window, a `sheet` over
 * the chat's right side on a medium one, or a `place` of its own instead of the chat on a narrow
 * one.
 */
export type PanelPlace = "beside" | "sheet" | "place";

const placeClass: Record<PanelPlace, string> = {
  // Beside the chat past a 1px line, as the list column is (`messenger.framed-list`).
  beside: "w-80 shrink-0 border-s border-border bg-app-panel",
  // Over the chat's end inside the page's framed panel, which clips it: a start line and a
  // shadow, no edge or corners of its own.
  sheet: "absolute inset-y-0 end-0 z-10 w-80 border-s border-border bg-app-panel shadow-2",
  // Instead of the chat, inside the page's framed panel, so no second edge.
  place: "min-w-0 flex-1 bg-app-panel",
};

/** The header's height: beside the chat, the chat header's 64px, so the two meet in one line. */
const headerHeightClass: Record<PanelPlace, string> = {
  beside: "h-16 shrink-0",
  sheet: "py-3",
  place: "py-3",
};

/**
 * The activity panel (`messenger.activity-panel`, HAL-18558 revision 3): "Chief's activity", the
 * agent's status, the task it works on (or "This chat · Answering you") and its pull requests, or
 * its last run once it ended. Read-only: its only actions are the pull requests' links. Its status
 * dot is still; only the chat's working line moves. Beside the chat it fades in, as an opened chat
 * does (motion 1); a sheet comes in from the end and fades out as it closes, and **Esc** closes it;
 * a place has **‹ Chief** to go back (`messenger.activity-widths`). A sheet or a place takes the
 * focus as it opens, since it covers the button that opened it. In a channel, an agent's view has
 * **‹ Channel** to go back to the channel's agents (`messenger.activity-channel`), in the header's
 * leading slot, one back link per level: on a narrow window it takes the place of **‹ Launch**.
 */
export function ActivityPanel({
  title,
  chat,
  shows,
  place = "beside",
  onClose,
  onBack,
  onList,
  children,
}: {
  /** The panel's heading: "Chief's activity", or in a channel "Activity in Launch". */
  readonly title: string;
  /** The chat's name, for a place's way back to it: "‹ Chief". */
  readonly chat: string;
  /** What the body shows; when it changes, the body cross-fades to it. */
  readonly shows: string | undefined;
  readonly place?: PanelPlace;
  readonly onClose: () => void;
  /** Back from an agent's view to the channel's agents; none outside a channel. */
  readonly onBack?: (() => void) | undefined;
  /** While a run's list of steps shows: back from it to the panel, as **‹ Activity**. */
  readonly onList?: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  const aside = useRef<HTMLElement>(null);
  const close = usePanelMotion(aside, place, onClose);
  const body = useRef<HTMLDivElement>(null);
  useFadeIn(body, shows);
  useChannelFocus(aside, onBack !== undefined);
  useFocusStaysInPanel(aside);
  const onKeyDown = (event: KeyboardEvent) => {
    if (place !== "sheet" || event.key !== "Escape") return;
    event.preventDefault();
    close();
  };
  return (
    <aside
      ref={aside}
      id={activityPanelId}
      aria-labelledby={activityTitleId}
      onKeyDown={onKeyDown}
      className={`flex flex-col ${placeClass[place]}`}
    >
      <PanelHeader
        title={title}
        chat={chat}
        place={place}
        onClose={close}
        onBack={onBack}
        onList={onList}
      />
      <div
        ref={body}
        data-activity-body=""
        className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4"
      >
        {children}
      </div>
    </aside>
  );
}

/**
 * When the control that has the focus leaves the panel, as **Try again** does once a read works,
 * or a list's line does as a failed read replaces the list, the focus goes to the panel's heading,
 * never to the page (HAL-18567 review).
 */
function useFocusStaysInPanel(aside: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const panel = aside.current;
    if (panel === null) return;
    let focused: Element | null = null;
    const onFocusIn = (event: FocusEvent) => {
      focused = event.target instanceof Element ? event.target : null;
    };
    const watcher = new MutationObserver(() => {
      if (focused === null || focused.isConnected) return;
      focused = null;
      if (document.activeElement !== document.body && document.activeElement !== null) return;
      panel.querySelector<HTMLElement>(`#${activityTitleId}`)?.focus();
    });
    panel.addEventListener("focusin", onFocusIn);
    watcher.observe(panel, { childList: true, subtree: true });
    return () => {
      panel.removeEventListener("focusin", onFocusIn);
      watcher.disconnect();
    };
  }, [aside]);
}

/**
 * How the panel comes and goes: beside the chat it fades in; a sheet comes in from the end and
 * fades out as it closes; a sheet or a place takes the focus as it opens. Gives the panel's close.
 */
function usePanelMotion(
  aside: RefObject<HTMLElement | null>,
  place: PanelPlace,
  onClose: () => void,
): () => void {
  useFadeIn(aside, place === "beside");
  useLayoutEffect(() => {
    if (place === "sheet" && aside.current !== null) arriveFromEnd(aside.current);
  }, [aside, place]);
  useEffect(() => {
    if (place === "beside") return;
    // A sheet's ‹ Channel comes before its ×, so look for the close control first, then ‹ Channel.
    const panel = aside.current;
    const first =
      panel?.querySelector<HTMLElement>(`#${panelCloseId}`) ??
      panel?.querySelector<HTMLElement>("[data-back-to-channel], [data-back-to-activity]");
    first?.focus();
  }, [aside, place]);
  return () => {
    const sheet = aside.current;
    if (place !== "sheet" || sheet === null) return onClose();
    leave(sheet).then(onClose, (error: unknown) => {
      reportMotion(error);
      onClose();
    });
  };
}

/**
 * "Chief's activity", with **×** to close it, or on a narrow window **‹ Chief** to go back; a
 * channel's agent view leads with **‹ Channel** instead.
 */
function PanelHeader({
  title,
  chat,
  place,
  onClose,
  onBack,
  onList,
}: {
  readonly title: string;
  readonly chat: string;
  readonly place: PanelPlace;
  readonly onClose: () => void;
  readonly onBack: (() => void) | undefined;
  readonly onList: (() => void) | undefined;
}) {
  return (
    <div
      className={`flex items-center gap-2 border-b border-border px-4 ${headerHeightClass[place]}`}
    >
      <LeadingBack chat={chat} place={place} onClose={onClose} onBack={onBack} onList={onList} />
      <h2
        id={activityTitleId}
        tabIndex={-1}
        className="flex-1 truncate rounded-sm text-body-strong focus-ring"
      >
        <bdi>{title}</bdi>
      </h2>
      {place === "place" ? null : (
        <Button
          id={panelCloseId}
          variant="ghost"
          size="sm"
          icon={<CloseIcon />}
          label={activityWords.close}
          onClick={onClose}
        />
      )}
    </div>
  );
}

/** The header's one back link: ‹ Activity from a list, ‹ Channel, or a narrow window's ‹ Chief. */
function LeadingBack({
  chat,
  place,
  onClose,
  onBack,
  onList,
}: {
  readonly chat: string;
  readonly place: PanelPlace;
  readonly onClose: () => void;
  readonly onBack: (() => void) | undefined;
  readonly onList: (() => void) | undefined;
}) {
  if (onList !== undefined) return <BackToActivity onBack={onList} />;
  if (onBack !== undefined) return <BackToChannel onBack={onBack} />;
  if (place !== "place") return null;
  return (
    <button
      type="button"
      id={panelCloseId}
      aria-label={activityWords.backTo(chat)}
      onClick={onClose}
      className="focus-ring inline-flex min-h-6 items-center rounded-sm px-1 text-small text-fg-muted hover:text-fg"
    >
      <span aria-hidden="true">‹ </span>
      <bdi>{chat}</bdi>
    </button>
  );
}
