import type { PreferenceStore } from "@halonicjs/app";
import type { MessagingId } from "@halonicjs/ports";
import { swap } from "@halonicjs/studio-kit";
import type { EngineWords } from "@halonicjs/studio-shell";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { ActivityTask, ActivityView } from "../activity.ts";
import { type ActivityRead, activityFor } from "../activity-reader.ts";
import { activityWords } from "../activity-words.ts";
import { isChannel } from "../channel.ts";
import { agentRow, channelAgentLines, unreadAgentLines } from "../channel-activity.ts";
import { chatAgent } from "../chat-name.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";
import { ActivityBody, isListing } from "./activity-body.tsx";
import { ChannelAgents, type ChannelList } from "./activity-channel.tsx";
import { ActivityPanel, type PanelPlace, panelCloseId } from "./activity-panel.tsx";
import {
  ActivityToggleContext,
  type ActivityWidth,
  useActivityKey,
  useActivityOpen,
  useActivityWidth,
} from "./activity-toggle.tsx";
import { reportMotion } from "./load-states.tsx";
import { useActivityReads } from "./use-activity.tsx";

/** Where the panel goes in each window width (HAL-18558 section 3). */
const placeIn: Record<ActivityWidth, PanelPlace> = {
  wide: "beside",
  medium: "sheet",
  narrow: "place",
};

/**
 * The open chat with its activity panel (`messenger.activity-panel`, `messenger.activity-widths`):
 * it gives the chat's header button and working line the panel's toggle, and draws the panel
 * beside the chat on a wide window, as a sheet over its right side on a medium one, or instead of
 * it on a narrow one, where the panel and the chat slide in as places do (motion 2). The chat stays
 * mounted while the panel takes its place, so nothing typed is lost. Closing the panel puts focus
 * back on the header button. **Ctrl+I** opens and closes it as the button and the panel's own
 * **×** or **‹ Chief** do. In a channel the panel lists the channel's agents, and picking one shows
 * that agent's view (`messenger.activity-channel`).
 */
export function ActivityHost({
  messenger,
  row,
  words,
  width,
  preferences,
  children,
}: {
  readonly messenger: Messenger;
  readonly row: ConversationRow;
  readonly words: EngineWords;
  readonly width: ActivityWidth;
  /** Where the panel's open or closed is kept on a wide window. */
  readonly preferences: PreferenceStore | undefined;
  /** The chat's pane. */
  readonly children: ReactNode;
}) {
  const [open, toggle] = useActivityOpen(width, preferences);
  const shown = useShownAgent(messenger, row, open);
  const name = chatAgent(row)?.name ?? row.conversation.title;
  const working = shown.working;
  const said = useRunAnnouncement(shown.name, shown.activity?.view);
  const host = useRef<HTMLDivElement>(null);
  const place = placeIn[width];
  const { go, opens } = usePlaceMotion(host, place, toggle);
  const title = shown.buttonTitle;
  const value = useMemo(
    () => ({ open, working, title, toggle: opens }),
    [open, working, title, opens],
  );
  const list = useStepsList(host, shown, open);
  const close = useCallback(() => {
    // The panel is gone; focus goes back to the button that opens it.
    go("back");
    host.current?.querySelector<HTMLElement>("button[aria-controls][aria-pressed]")?.focus();
  }, [go]);
  useCloseKey(host, open, opens, close);
  return (
    <ActivityToggleContext value={value}>
      <div ref={host} className="relative flex min-w-0 flex-1">
        <p role="status" className="sr-only">
          <span key={said.count}>{said.text}</span>
        </p>
        <div className={open && place === "place" ? "hidden" : "contents"}>{children}</div>
        {open ? (
          <ActivityPanel
            title={list.listing ? activityWords.steps.title : shown.title}
            chat={name}
            shows={shownKey(shown, list.listing)}
            place={place}
            onClose={close}
            onBack={shown.back}
            onList={list.listing ? list.back : undefined}
          >
            <ShownBody
              shown={shown}
              messenger={messenger}
              words={words}
              listedRun={list.listedRun}
              onList={list.open}
            />
          </ActivityPanel>
        ) : null}
      </div>
    </ActivityToggleContext>
  );
}

/**
 * What the panel's body shows, so it cross-fades when that changes: the channel's agents, an
 * agent's activity in its state, or a run's list of steps (P6.2, 200 ms; 120 ms with reduced
 * motion, P6.20).
 */
function shownKey(shown: ShownAgent, listing: boolean): string | undefined {
  if (shown.activity === undefined) return "agents";
  return listing ? "steps" : shown.activity.view?.kind;
}

/** The run whose list of steps shows, and the ways out of it. */
interface StepsList {
  readonly listedRun: MessagingId | undefined;
  readonly listing: boolean;
  readonly open: (run: MessagingId | undefined) => void;
  /** **‹ Activity**: back to the panel, with the focus on the link that opened the list. */
  readonly back: () => void;
}

/**
 * The run whose list of steps shows. Kept here, since the list leads the header with ‹ Activity
 * and its own title (Noah's design check, HAL-21855). Only **‹ Activity** puts the focus back on
 * the link that opened the list (section 3): a list that closes because the next run started
 * leaves the focus where it is, in the composer say. However the panel closes, the list closes with
 * it, so the panel opens again on the activity (HAL-18567 review).
 */
function useStepsList(
  host: RefObject<HTMLDivElement | null>,
  shown: ShownAgent,
  panelOpen: boolean,
): StepsList {
  const [listedRun, setListedRun] = useState<MessagingId | undefined>(undefined);
  const listing = shown.activity !== undefined && isListing(shown.activity.view, listedRun);
  const returning = useRef(false);
  useEffect(() => {
    if (listing || !returning.current) return;
    returning.current = false;
    host.current?.querySelector<HTMLElement>("[data-open-steps]")?.focus();
  }, [host, listing]);
  const back = useCallback(() => {
    returning.current = true;
    setListedRun(undefined);
  }, []);
  useEffect(() => {
    if (!panelOpen) setListedRun(undefined);
  }, [panelOpen]);
  // The list and the activity share the panel's body, and the list jumps it to its end, so the
  // activity comes back where the person left it (HAL-18567 review).
  const activityScroll = useRef<number | undefined>(undefined);
  const bodyOf = useCallback(
    () => host.current?.querySelector<HTMLElement>("[data-activity-body]") ?? undefined,
    [host],
  );
  const open = useCallback(
    (run: MessagingId | undefined) => {
      activityScroll.current = bodyOf()?.scrollTop;
      setListedRun(run);
    },
    [bodyOf],
  );
  useLayoutEffect(() => {
    const scrollTop = activityScroll.current;
    const body = bodyOf();
    if (listing || scrollTop === undefined || body === undefined) return;
    activityScroll.current = undefined;
    body.scrollTop = scrollTop;
  }, [listing, bodyOf]);
  return { listedRun, listing, open, back };
}

/**
 * **Ctrl+I**: closes through the panel's own **×** or **‹ Chief**, so it moves and puts focus back
 * as they do (HAL-18567 review); where neither shows (a narrow window's channel agent view, led by
 * **‹ Channel**), it closes as **‹ Chief** would. Opens as the header button does.
 */
function useCloseKey(
  host: RefObject<HTMLDivElement | null>,
  open: boolean,
  opens: () => void,
  close: () => void,
): void {
  const press = useCallback(() => {
    const closes = host.current?.querySelector<HTMLElement>(`#${panelCloseId}`);
    if (closes) closes.click();
    else if (open) close();
    else opens();
  }, [host, open, opens, close]);
  useActivityKey(press);
}

/** The panel's body: the channel's agents, or one agent's activity. */
function ShownBody({
  shown,
  messenger,
  words,
  listedRun,
  onList,
}: {
  readonly shown: ShownAgent;
  readonly messenger: Messenger;
  readonly words: EngineWords;
  readonly listedRun: MessagingId | undefined;
  readonly onList: (run: MessagingId | undefined) => void;
}) {
  if (shown.activity === undefined) {
    return <ChannelAgents list={shown.list} words={words} onPick={shown.pick} />;
  }
  return (
    <ActivityBody
      name={shown.name}
      activity={shown.activity}
      messenger={messenger}
      words={words}
      listedRun={listedRun}
      onList={onList}
    />
  );
}

/** Whose activity the panel shows, and how to move between a channel's agents. */
interface ShownAgent {
  /** "Chief", for the announcements and the body's words; a channel's title while it lists its agents. */
  readonly name: string;
  /** The panel's heading: "Chief's activity", or "Activity in Launch" while a channel lists its agents. */
  readonly title: string;
  /** The shown agent's activity; none while a channel lists its agents. */
  readonly activity: ActivityRead | undefined;
  /** The header button's name: the chat's heading, "Chief's activity" or "Activity in Launch". */
  readonly buttonTitle: string;
  /** The header button's dot: the agent, or one of the channel's agents, is working. */
  readonly working: boolean;
  /** A channel's agents, for its list; empty outside a channel. */
  readonly list: ChannelList;
  readonly pick: (agent: MessagingId) => void;
  /** Back to the channel's agents; none outside a channel's agent view. */
  readonly back: (() => void) | undefined;
}

/**
 * Whose activity the panel shows: a chat's agent; in a channel, its agents' lines until the
 * person picks one, then that agent, with `back` to the lines. A channel reads every agent's runs
 * at once. Its header button's dot shows while any of its agents works, and its name is the
 * channel's heading, "Activity in Launch", whichever agent shows (HAL-18567 review).
 */
function useShownAgent(messenger: Messenger, row: ConversationRow, open: boolean): ShownAgent {
  const channel = isChannel(row);
  const agents = channel ? row.agents.map((agent) => agent.id) : [row.conversation.agent];
  const [picked, setPicked] = useState<MessagingId | undefined>(undefined);
  const reads = useActivityReads(messenger, agents, open, picked);
  const now = messenger.now();
  const pick = useCallback((agent: MessagingId) => setPicked(agent), []);
  const back = useCallback(() => setPicked(undefined), []);
  if (!channel) {
    const activity = activityFor(reads, row, now);
    const name = chatAgent(row)?.name ?? row.conversation.title;
    const title = activityWords.title(name);
    return {
      name,
      title,
      buttonTitle: title,
      activity,
      working: activity.view?.kind === "working",
      list: {
        channel: name,
        lines: [],
        loading: false,
        failure: undefined,
        readNow: reads.readNow,
      },
      pick,
      back: undefined,
    };
  }
  const channelTitle = activityWords.activityIn(row.conversation.title);
  const list: ChannelList = {
    channel: row.conversation.title,
    lines:
      reads.read === undefined
        ? unreadAgentLines(row)
        : channelAgentLines(row, reads.read.runs, reads.read.pulls, now),
    loading: reads.read === undefined,
    failure: reads.failure,
    readNow: reads.readNow,
  };
  const working = list.lines.some((line) => line.working);
  const agent = row.agents.find((each) => each.id === picked);
  if (agent === undefined) {
    return {
      name: row.conversation.title,
      title: channelTitle,
      buttonTitle: channelTitle,
      activity: undefined,
      working,
      list,
      pick,
      back: undefined,
    };
  }
  const activity = activityFor(reads, agentRow(row, agent.id), now);
  return {
    name: agent.name,
    title: activityWords.title(agent.name),
    buttonTitle: channelTitle,
    activity,
    working,
    list,
    pick,
    back,
  };
}

/**
 * On a narrow window the panel is a place you go to, and the chat one you come back to: each
 * slides in as places do (motion 2). Elsewhere the panel just opens and closes.
 */
function usePlaceMotion(
  host: RefObject<HTMLDivElement | null>,
  place: PanelPlace,
  toggle: () => void,
) {
  const go = useCallback(
    (way: "in" | "back") => {
      const pane = host.current;
      if (place !== "place" || pane === null) return flushSync(toggle);
      swap(pane, () => flushSync(toggle), way).catch(reportMotion);
    },
    [host, place, toggle],
  );
  const opens = useCallback(() => (place === "place" ? go("in") : toggle()), [place, go, toggle]);
  return { go, opens };
}

/**
 * What the host's status region reads out: once when the agent's run starts ("Chief started:
 * ACME-7 Ship the site") and once when it ends ("Chief finished: …"), never on the first read or
 * on the minute-by-minute times.
 */
function useRunAnnouncement(name: string, view: ActivityView | undefined) {
  const [said, setSaid] = useState({ text: "", count: 0 });
  const before = useRef<ActivityView | undefined>(undefined);
  useEffect(() => {
    const last = before.current;
    before.current = view;
    if (last === undefined || view === undefined || last.kind === view.kind) return;
    if (view.kind === "working") {
      const text = activityWords.announceStarted(name, taskName(view.task));
      setSaid((was) => ({ text, count: was.count + 1 }));
    } else if (last.kind === "working" && view.kind === "ended") {
      const text = activityWords.announceFinished(name, taskName(view.task));
      setSaid((was) => ({ text, count: was.count + 1 }));
    }
  }, [name, view]);
  return said;
}

/** "ACME-7 Ship the site", or "This chat" for a run that answers it. */
function taskName(task: ActivityTask): string {
  if (task.onChat) return activityWords.thisChat;
  const parts = [task.identifier, task.title].filter((part) => part !== undefined);
  return parts.length === 0 ? activityWords.run(task.run) : parts.join(" ");
}

/**
 * The chat with its activity panel (`messenger.activity-panel`), where one is offered: a chat or a
 * channel, with an agent host serving the activity (`messenger.activity-channel`).
 */
export function WithActivity({
  messenger,
  row,
  words,
  preferences,
  children,
}: {
  readonly messenger: Messenger;
  readonly row: ConversationRow | undefined;
  readonly words: EngineWords;
  readonly preferences: PreferenceStore | undefined;
  readonly children: ReactNode;
}) {
  const width = useActivityWidth();
  if (messenger.activity === undefined || row === undefined) {
    return children;
  }
  return (
    <ActivityHost
      key={row.conversation.id}
      messenger={messenger}
      row={row}
      words={words}
      width={width}
      preferences={preferences}
    >
      {children}
    </ActivityHost>
  );
}
