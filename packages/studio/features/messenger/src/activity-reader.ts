import type { MessagingId, PullRequestList, TeamRuns, WorkItem } from "@halonicjs/ports";
import { type ActivityView, activityView } from "./activity.ts";
import { type EarlierRun, earlierToday, type NextTask, nextFor } from "./activity-today.ts";
import type { ConversationRow, Messenger } from "./messenger.ts";

/** What the reads of the activity brought: none yet, or the newest runs, pull requests and work. */
export interface ActivityReadState {
  readonly read:
    | { readonly runs: readonly TeamRuns[]; readonly pulls: readonly PullRequestList[] }
    | undefined;
  readonly work: readonly WorkItem[];
  readonly failure: unknown;
}

/** {@link ActivityReadState} with a way to read again now, as a screen holds it. */
export interface ActivityReads extends ActivityReadState {
  readonly readNow: () => void;
}

/** What the panel last read: nothing yet, the agent's activity, and whether the newest read failed. */
export interface ActivityRead {
  readonly view: ActivityView | undefined;
  /** Today's earlier runs, for an idle agent's **Earlier today**. */
  readonly earlier: readonly EarlierRun[];
  /** The open tasks the agent holds, for **Next**. */
  readonly next: readonly NextTask[];
  readonly failure: unknown;
  readonly read: () => void;
}

/**
 * Reads what agents are doing for the activity panel (`messenger.activity-panel`): their runs since
 * local midnight, the pull requests and the work they hold. A failed read keeps what was read last.
 * The work is read on its own: when only that read fails, **Next** is empty and the rest still
 * shows (HAL-18567 review). The screen says how often to read; this holds no timer.
 *
 * @example
 * const reader = new ActivityReader(messenger);
 * reader.subscribe(() => draw(reader.snapshot()));
 * reader.read([row.conversation.agent]);
 */
export class ActivityReader {
  private state: ActivityReadState = { read: undefined, work: [], failure: undefined };
  private readonly listeners = new Set<() => void>();
  // Counts the reads, so an answer that lands after a newer read's never shows.
  private reads = 0;
  private readonly messenger: Pick<Messenger, "activity" | "now" | "work">;

  constructor(messenger: Pick<Messenger, "activity" | "now" | "work">) {
    this.messenger = messenger;
  }

  /** What was read; the same object until a read lands. */
  readonly snapshot = (): ActivityReadState => this.state;

  /** Calls `listener` each time a read lands. Returns a function that stops the calls. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Reads the activity of `agents`: one chat's agent, or a channel's agents. In a channel,
   * `picked` is the agent whose view the panel shows, if any. Where no agent host serves the
   * activity, it reads nothing.
   */
  read(agents: readonly MessagingId[], picked?: MessagingId): void {
    const activity = this.messenger.activity;
    if (activity === undefined) return;
    this.reads += 1;
    const thisRead = this.reads;
    const since = startOfToday(this.messenger.now()).toISOString();
    Promise.all([readRuns(activity, agents, since, picked), activity.pullRequests()]).then(
      ([runs, pulls]) => {
        if (thisRead === this.reads) this.set({ read: { runs, pulls }, failure: undefined });
      },
      (error: unknown) => {
        console.error("The Messenger couldn't read the agent's activity:", error);
        if (thisRead === this.reads) this.set({ failure: error });
      },
    );
    this.messenger.work().then(
      (items) => {
        if (thisRead === this.reads) this.set({ work: items });
      },
      (error: unknown) => {
        console.error("The Messenger couldn't read the agent's tasks:", error);
        if (thisRead === this.reads) this.set({ work: [] });
      },
    );
  }

  private set(change: Partial<ActivityReadState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}

/** What the panel shows of `row`'s agent from the reads. */
export function activityFor(reads: ActivityReads, row: ConversationRow, now: Date): ActivityRead {
  const { read, work, failure, readNow } = reads;
  const agent = row.conversation.agent;
  if (read === undefined) return { view: undefined, earlier: [], next: [], failure, read: readNow };
  const view = activityView(row, read.runs, read.pulls, now);
  const shown = view.kind === "idle" ? undefined : view.task;
  return {
    view,
    earlier: earlierToday(agent, read.runs, shown?.runId),
    next: nextFor(agent, work, shown?.taskId),
    failure,
    read: readNow,
  };
}

/**
 * The runs of `agents` since `since`. One agent's are read on their own; several agents' are read
 * in one call, the workspace's newest runs. A source always lists its live runs, so that call only
 * leaves out older finished ones on a busy day: the channel's lines stay right, but the picked
 * agent's "Idle · last run ended …" and **Earlier today** could miss a run. So when a source says
 * it left some out, only the `picked` agent's runs are read on their own as well, and take the
 * place of theirs in the workspace's: two reads at most (HAL-18567 review).
 */
async function readRuns(
  activity: NonNullable<Messenger["activity"]>,
  agents: readonly MessagingId[],
  since: string,
  picked: MessagingId | undefined,
): Promise<readonly TeamRuns[]> {
  const [only, ...others] = agents;
  if (only === undefined) return [];
  if (others.length === 0) return activity.runs({ agent: only, since });
  const all = await activity.runs({ since });
  if (picked === undefined || all.every((each) => each.complete)) return all;
  const own = await activity.runs({ agent: picked, since });
  const withoutPicked = all.map((each) => ({
    ...each,
    runs: each.runs.filter((run) => run.agent !== picked),
  }));
  return [...withoutPicked, ...own];
}

function startOfToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
