import type { RunSummary } from "@halonicjs/events";
import type { PlaceSignal, ViewRef } from "@halonicjs/studio-shell";
import { AnswerTimedOut, withTimeout } from "./answer-timeout.ts";
import type { InboxAnsweredView } from "./answered-view.ts";
import {
  type AfterAnswer,
  type InboxDecisions,
  inboxDecisions,
  wasDecidedElsewhere,
} from "./decide.ts";
import { inboxSignal } from "./inbox-count.ts";
import {
  type InboxItem,
  inboxItems,
  needsYouOrder,
  type RunItem,
  type SetupItem,
  setupKey,
  type WaitItem,
} from "./inbox-items.ts";
import type { InboxRuns } from "./inbox-runs.ts";
import type { InboxNotices } from "./notices/inbox-notices.ts";
import {
  doneItems,
  type ProposalItem,
  type ProposalLists,
  proposalListsOf,
  type RunProposalEntry,
} from "./proposal-items.ts";
import { type ReadMarks, StoredReadMarks } from "./read-marks.ts";
import type { InboxSetupSource, SetupEntry } from "./setup-source.ts";
import type { InboxWaitContext } from "./wait-context.ts";

/** What the Inbox holds now. */
export interface InboxState {
  /**
   * What waits for you: setup items first, most recently changed first, then run items, newest
   * first. The last list that loaded, or none before the first.
   */
  readonly items: readonly InboxItem[];
  /** The proposals settled in the last 30 days, the one settled last first: the Done heading's. */
  readonly done: readonly ProposalItem[];
  /** The proposals with nothing left to decide, not settled yet: not counted, see `decidedItems`. */
  readonly decided: readonly ProposalItem[];
  /**
   * Those of {@link decided} that were already decided when this window first listed proposals: a
   * window that closed before their last toast went never settled them, so the page does (Q10).
   */
  readonly leftOver: readonly ProposalItem[];
  /** Whether a list has loaded once, so "nothing waiting" can be told from "not loaded yet". */
  readonly loaded: boolean;
  /**
   * Why the last load failed, until one succeeds. When the runs fail, the items stay as they
   * were; when a setup source fails, only its items do, and the rest still update.
   */
  readonly error: unknown;
  /**
   * Which load {@link error} came from: `runs`, `proposals` or `setup:<provider>`, so the stale
   * line can name it for a test or a bug report (`inbox.stale-source`). `undefined` without one.
   */
  readonly failedSource?: string | undefined;
  /**
   * Why the Done list didn't load, until it does. It keeps its last proposals and is the Done
   * heading's own error: Needs you and its buttons carry on (HAL-10916).
   */
  readonly doneError: unknown;
  /** When a load last succeeded in full, so a failed one can say how old the list is. */
  readonly updatedAt?: Date | undefined;
}

/**
 * The Inbox of one open workspace: its items and count, kept current, and
 * your answers. The sidebar's count, Home's Needs you and the Inbox page all
 * read this one service, so they show the same items and change together
 * (requirement `inbox.live`).
 *
 * @example
 * const inbox = new Inbox(runs);
 * inbox.subscribe(() => render(inbox.state.items));
 * const [first] = inbox.state.items;
 * if (first !== undefined && isRunItem(first)) await inbox.decisions.approve(first);
 */
export class Inbox {
  readonly decisions: InboxDecisions;
  /**
   * Notices a setup source leaves behind once its item is dealt with (the sandbox's "fixed"
   * notice); the Notices section shows them with the app's. Set where the sources are added.
   */
  extraNotices: InboxNotices | undefined;
  /** Which items the person opened (`inbox.read-marks`); the feature keeps them on the device. */
  readMarks: ReadMarks = new StoredReadMarks(null);
  #state: InboxState = {
    items: [],
    done: [],
    decided: [],
    leftOver: [],
    loaded: false,
    error: undefined,
    doneError: undefined,
  };
  readonly #runs: InboxRuns;
  readonly #listeners = new Set<() => void>();
  readonly #stopWatching: () => void;
  /** The setup sources, each with the function that stops watching it. */
  readonly #setupSources = new Map<InboxSetupSource, () => void>();
  /** Each setup source's items from its last load that succeeded, kept while it fails. */
  readonly #setupItems = new Map<InboxSetupSource, readonly SetupItem[]>();
  readonly #answeredViews = new Set<InboxAnsweredView>();
  /** The open and the decided proposals from the last load that succeeded, kept while it fails. */
  #proposals: ProposalLists = { open: [], decided: [] };
  /** The run ids of {@link InboxState.leftOver}, from the first load that listed proposals. */
  #leftOver: ReadonlySet<string> | undefined;
  /** The done proposals from the last load that succeeded, kept while it fails. */
  #doneItems: readonly ProposalItem[] = [];
  /**
   * The items you have answered, by key and waiting time; they stay out until a load no longer
   * lists them. The time tells a step the run came back to from the one you answered.
   */
  readonly #answered = new Set<string>();
  /** Each item you answered here, by key, with its event, for its header (`inbox.answered-header`). */
  readonly #answers = new Map<string, string>();
  /** The open proposals the computer last reported, for a window that lists none itself. */
  #openElsewhere = 0;
  #loads = 0;
  #disposed = false;

  readonly #now: () => Date;

  constructor(runs: InboxRuns, now: () => Date = () => new Date()) {
    this.#runs = runs;
    this.#now = now;
    this.decisions = this.#answering(inboxDecisions(runs));
    this.#stopWatching = runs.subscribe(() => void this.refresh());
    void this.refresh();
  }

  get state(): InboxState {
    return this.#state;
  }

  /** The count for Home's Needs you: every item that waits. The sidebar counts the new ones. */
  signal(): PlaceSignal {
    return inboxSignal(this.#state.items);
  }

  /**
   * Adds a provider's setup source: its accounts become setup items, and the Inbox loads again
   * whenever the source changes. Returns a function that takes the source out again. A provider
   * has one source: one added for a provider that already has one is not added, so no two items
   * share a key.
   *
   * @example
   * const remove = inbox.addSetupSource(googleSetups);
   */
  addSetupSource(source: InboxSetupSource): () => void {
    if (this.#disposed || this.#hasProvider(source.provider)) return () => {};
    this.#setupSources.set(
      source,
      source.subscribe(() => void this.refresh()),
    );
    void this.refresh();
    return () => {
      const stop = this.#setupSources.get(source);
      if (stop === undefined) return;
      stop();
      this.#setupSources.delete(source);
      this.#setupItems.delete(source);
      void this.refresh();
    };
  }

  /**
   * Adds a view that takes a wait card's place once an answer it claims is recorded. Returns a
   * function that takes it out again.
   *
   * @example
   * const remove = inbox.addAnsweredView({ claims: (item) => item.runId === firstRunId, view });
   */
  addAnsweredView(source: InboxAnsweredView): () => void {
    if (this.#disposed) return () => {};
    this.#answeredViews.add(source);
    return () => this.#answeredViews.delete(source);
  }

  /** The view of the first added source that claims this answer, or `undefined` when none does. */
  answeredView(item: WaitItem, event: string, after: AfterAnswer): ViewRef | undefined {
    return this.answeredSource(item, event, after)?.view;
  }

  /** The first added source that claims this answer, `afterClose` and all, or `undefined`. */
  answeredSource(item: WaitItem, event: string, after: AfterAnswer): InboxAnsweredView | undefined {
    return [...this.#answeredViews].find((source) => source.claims(item, event, after));
  }

  /**
   * Loads the waiting runs and the setup sources again. Each source loads on its own: one that
   * fails keeps its last items and sets {@link InboxState.error}, while the runs and the other
   * sources still update, so a provider's broken setup never hides a run that waits. When loads
   * overlap, only the last one started counts, so an older answer never overwrites a newer one.
   * Once the workspace has closed it does nothing, and a load still on its way is dropped.
   */
  async refresh(): Promise<void> {
    if (this.#disposed) return;
    const load = ++this.#loads;
    const sources = [...this.#setupSources.keys()];
    const [[runs, proposals, done], lists] = await Promise.all([
      Promise.allSettled([
        this.#runs.waiting(),
        this.#proposalsAndElsewhere(),
        this.#runs.doneProposals?.() ?? [],
      ] as const),
      Promise.allSettled(sources.map((source) => source.list())),
    ]);
    if (load !== this.#loads || this.#disposed) return;
    if (runs.status === "rejected") {
      this.#set({ ...this.#state, error: runs.reason, failedSource: "runs" });
      return;
    }
    let error: unknown;
    let failedSource: string | undefined;
    const setups = sources.flatMap((source, index) => {
      const list = lists[index];
      if (list?.status === "fulfilled") {
        const items = list.value.map((entry) => setupItem(source.provider, entry));
        this.#setupItems.set(source, items);
        return items;
      }
      failedSource ??= `setup:${source.provider}`;
      error ??= list?.reason;
      return this.#setupItems.get(source) ?? [];
    });
    const nameOfItem = (id: string) => this.#runs.itemName?.(id) ?? id;
    if (proposals.status === "fulfilled") {
      this.#proposals = proposalListsOf(proposals.value, nameOfItem);
      this.#leftOver ??= new Set(this.#proposals.decided.map((item) => item.runId));
    } else {
      failedSource ??= "proposals";
      error ??= proposals.reason;
    }
    if (done.status === "fulfilled") this.#doneItems = doneItems(done.value, nameOfItem);
    const items = inboxItems(runs.value, (id) => this.#runs.agentName?.(id) ?? id);
    const listed = new Set(items.map(answerId));
    for (const id of this.#answered) if (!listed.has(id)) this.#answered.delete(id);
    const waiting = items.filter((item) => !this.#answered.has(answerId(item)));
    // A run that came back to a step you answered waits again: its header shows the wait.
    for (const item of waiting) this.#answers.delete(item.key);
    this.#set({
      items: needsYouOrder(setups, waiting, this.#proposals.open),
      done: this.#doneItems,
      decided: this.#proposals.decided,
      leftOver: this.#proposals.decided.filter((item) => this.#leftOver?.has(item.runId)),
      loaded: true,
      error,
      failedSource,
      doneError: done.status === "rejected" ? done.reason : undefined,
      updatedAt: error === undefined ? this.#now() : this.#state.updatedAt,
    });
  }

  /**
   * The event you answered the item `key` with in this window, such as "approve", or `undefined`
   * when you didn't (`inbox.answered-header`).
   */
  answerOf(key: string): string | undefined {
    return this.#answers.get(key);
  }

  /** The proposals this window lists, keeping the computer's count; either failing fails both. */
  async #proposalsAndElsewhere(): Promise<readonly RunProposalEntry[]> {
    const [listed, elsewhere] = await Promise.all([
      this.#runs.proposals?.() ?? [],
      this.#runs.openProposalsElsewhere?.() ?? 0,
    ]);
    this.#openElsewhere = elsewhere;
    return listed;
  }

  /** Whether the computer had an open proposal at the last load (`inbox.proposals-elsewhere-open`). */
  get proposalsElsewhere(): boolean {
    return this.#openElsewhere > 0;
  }

  /** What the runs' host said about a waiting run; `undefined` when it says nothing. */
  waitContext(runId: string): InboxWaitContext | undefined {
    return this.#runs.waitContext?.(runId);
  }

  /** Lets a source drop a `fixed` item once it isn't open any more. */
  releaseSetup(item: SetupItem): void {
    if (item.fixed === true) this.setupSource(item.provider)?.release?.(item.account);
  }

  /** The setup source of a provider, for its name and its item's view. */
  setupSource(provider: string): InboxSetupSource | undefined {
    for (const source of this.#setupSources.keys()) if (source.provider === provider) return source;
    return undefined;
  }

  /** Calls `listener` after every change of {@link state}. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /**
   * Stops watching the runs, when the workspace closes. The workspace's
   * `ServiceRegistry` calls it as it disposes its services.
   */
  dispose(): void {
    this.#disposed = true;
    this.#stopWatching();
    for (const stop of this.#setupSources.values()) stop();
    this.#setupSources.clear();
    this.#setupItems.clear();
    this.#answeredViews.clear();
    this.#answers.clear();
    this.#listeners.clear();
  }

  #hasProvider(provider: string): boolean {
    return this.setupSource(provider) !== undefined;
  }

  #set(state: InboxState): void {
    this.#state = state;
    for (const listener of [...this.#listeners]) listener();
  }

  /**
   * Your answers, which take their item out as soon as the run has them, so
   * the count drops before the next load. A failed answer leaves it in.
   */
  #answering(decisions: InboxDecisions): InboxDecisions {
    const settle = async (item: RunItem, event: string, sent: Promise<RunSummary>) => {
      let summary: RunSummary;
      try {
        summary = await withTimeout(sent);
      } catch (error) {
        // The run may have moved on, or the answer may have gone through late: read the list again,
        // so the item leaves if nothing waits on it. A failed answer still leaves it in until then.
        if (wasDecidedElsewhere(error) || error instanceof AnswerTimedOut) void this.refresh();
        throw error;
      }
      this.#answered.add(answerId(item));
      this.#answers.set(item.key, event);
      this.#set({
        ...this.#state,
        items: this.#state.items.filter((shown) => shown.key !== item.key),
      });
      void this.refresh();
      return summary;
    };
    return {
      approve: (item) => settle(item, "approve", decisions.approve(item)),
      reject: (item) => settle(item, "reject", decisions.reject(item)),
      askForChanges: (item, note) =>
        settle(item, "ask-for-changes", decisions.askForChanges(item, note)),
      answer: (item, event) => settle(item, event, decisions.answer(item, event)),
    };
  }
}

function answerId(item: RunItem): string {
  return `${item.key}@${item.since}`;
}

function setupItem(provider: string, entry: SetupEntry): SetupItem {
  return {
    kind: "setup",
    key: setupKey(provider, entry.account),
    provider,
    account: entry.account,
    title: entry.title,
    progress: entry.progress,
    changedAt: entry.changedAt,
    needsSecret: entry.needsSecret === true,
    ...(entry.fixed === true ? { fixed: true } : {}),
  };
}
