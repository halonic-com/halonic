import type { RunSummary } from "@halonicjs/events";
import type { SendOptions } from "@halonicjs/ports";
import { type ErrorKind, KindedError } from "@halonicjs/std";
import type { InboxRuns, InboxWaitContext } from "@halonicjs/studio-feature-inbox/api";
import { unreachableWords, WorkspaceUntrusted } from "@halonicjs/studio-shell";
import { keepNewest, waitContextsOf } from "./served-wait-context.ts";
import { type PollTimer, runsPollInterval, systemTimer } from "./workspace-runs.ts";

/** The page's own `fetch`: same address, same session. */
export type PageFetch = (path: string, init?: RequestInit) => Promise<Response>;

/** What {@link ServedInboxRuns} needs. */
export interface ServedInboxRunsOptions {
  readonly fetch: PageFetch;
  /** Defaults to `setInterval`. */
  readonly timer?: PollTimer;
  /** Calls its listener when the window comes to the front; returns a function that stops it. */
  readonly onFocus?: (listener: () => void) => () => void;
  /** How long a request may take, in ms. Defaults to 15 s. */
  readonly timeoutMs?: number;
}

/** How long a request may take before it counts as not reached (a stalled mobile connection never answers). */
const requestTimeout = 15_000;

/** How a refusal by the computer reads, by its HTTP status. */
function kindOfStatus(status: number): ErrorKind {
  switch (status) {
    case 400:
    case 415:
      return "invalid_input";
    case 401:
      return "unauthenticated";
    case 403:
      return "denied";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 429:
      return "limit_reached";
    default:
      return "unavailable";
  }
}

/** The sentence for a refusal. It is ours, never the body's text, so nothing from the wire is shown. */
function refusal(status: number, doing: string, listing: boolean): KindedError {
  const kind = kindOfStatus(status);
  const why: Record<ErrorKind, string> = {
    invalid_input: `The computer didn't understand the request to ${doing}.`,
    unauthenticated: `Sign in again to ${doing}.`,
    denied: listing
      ? `The computer refused to ${doing}. This page may not be one it serves.`
      : `The computer refused to ${doing}. The workspace may not be trusted yet.`,
    not_found: listing
      ? `The computer doesn't offer that list, so Halonic couldn't ${doing}. It may be an older version.`
      : `That run is gone, so Halonic couldn't ${doing}.`,
    conflict: `The run doesn't take that answer now, so Halonic couldn't ${doing}. It may have moved on.`,
    limit_reached: `The computer has had too many requests just now, so Halonic couldn't ${doing}.`,
    unavailable: unreachableWords.reason(doing),
    internal: `Halonic couldn't ${doing}.`,
  };
  return new KindedError(kind, why[kind]);
}

/** The code the computer gives an answer it refuses because the workspace isn't trusted. */
const workspaceNotTrustedCode = "workspace_not_trusted";

/**
 * The refusal of an answer: a {@link WorkspaceUntrusted} when the computer's 403 says the
 * workspace isn't trusted, so the card says so and where to fix it (HAL-18926); else
 * {@link refusal}. Only the body's `code` is read, never its text.
 */
async function answerRefusal(response: Response, doing: string): Promise<KindedError> {
  if (response.status === 403) {
    const body: unknown = await response.json().catch(() => null);
    if (
      typeof body === "object" &&
      body !== null &&
      (body as { code?: unknown }).code === workspaceNotTrustedCode
    ) {
      return new WorkspaceUntrusted(
        `The computer refused to ${doing}. The workspace isn't trusted yet.`,
      );
    }
  }
  return refusal(response.status, doing, false);
}

/** Whether `value` is a run summary the Inbox can read: it is what the Inbox reads first. */
function isWaitingSummary(value: unknown): value is RunSummary {
  if (typeof value !== "object" || value === null) return false;
  const run = value as { id?: unknown; status?: unknown; accepts?: unknown; approvals?: unknown };
  return (
    typeof run.id === "string" &&
    run.status === "waiting" &&
    Array.isArray(run.accepts) &&
    Array.isArray(run.approvals)
  );
}

/**
 * By id, the agents' names from the list's `agents`, or `undefined` when it
 * isn't an object of names. A Map, so an id such as `constructor` is only a key.
 */
function agentNamesOf(value: unknown): ReadonlyMap<string, string> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return new Map(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

/** Whether `value` is a count: a whole number, not below 0. */
function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

async function ask(
  options: ServedInboxRunsOptions,
  path: string,
  doing: string,
  listing: boolean,
  init?: RequestInit,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? requestTimeout);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await options.fetch(path, { ...init, signal });
  } catch (cause) {
    throw new KindedError("unavailable", unreachableWords.reason(doing), {
      cause,
    });
  }
  if (!response.ok) {
    throw listing ? refusal(response.status, doing, listing) : await answerRefusal(response, doing);
  }
  try {
    return await response.json();
  } catch (cause) {
    throw new KindedError(
      "unavailable",
      `The computer's answer wasn't readable, so Halonic couldn't ${doing}.`,
      {
        cause,
      },
    );
  }
}

/**
 * The runs of the served workspace as the Inbox reads and answers them
 * (requirement `studio.served-inbox-runs`): it lists what waits with
 * `GET /api/waiting-runs` and sends approve, reject and wait answers with
 * `POST /api/runs/<id>/events`, naming the call or wait step it answers,
 * both on the page's own address and session.
 * It names each agent as the list last named it, and by its id when it didn't, and gives each
 * waiting run's context as the list last gave it (`studio.served-wait-context`).
 *
 * While anyone listens, the list is read again every 10 s and when the window
 * comes to the front, and listeners hear only when the waiting runs changed, or
 * once when a list that worked starts to fail and again when it works.
 *
 * @example
 * services.provide(InboxRunsService, new ServedInboxRuns({ fetch: (path, init) => fetch(path, init) }));
 */
export class ServedInboxRuns implements InboxRuns {
  readonly #options: ServedInboxRunsOptions;
  readonly #listeners = new Set<() => void>();
  #stopPolling: (() => void) | undefined;
  /** The waiting runs' ids and last events as the last poll saw them; `undefined` before the first. */
  #seen: string | undefined;
  /** By id, the agents' names the last readable list gave. */
  #agentNames: ReadonlyMap<string, string> = new Map();
  /** By run id, what the lists said about each waiting run, kept after it goes so its answered card still has it. */
  readonly #contexts = new Map<string, InboxWaitContext>();
  /** The open proposals on the computer as the last readable list counted them; 0 when it didn't. */
  #openProposals = 0;
  /** Whether the last poll failed, so the next good one must tell the listeners. */
  #missed = false;
  #polling = false;
  #disposed = false;

  constructor(options: ServedInboxRunsOptions) {
    this.#options = options;
  }

  async waiting(): Promise<RunSummary[]> {
    const answer = await ask(this.#options, "/api/waiting-runs", "list what waits for you", true);
    const { runs, agents, context, openProposals } = (answer ?? {}) as Record<string, unknown>;
    // One unreadable run rejects the whole list: the Inbox then shows "unavailable"
    // rather than a list with an item missing that someone is waiting on.
    if (!Array.isArray(runs) || !runs.every(isWaitingSummary)) {
      throw new KindedError(
        "unavailable",
        "The computer's list of waiting runs wasn't one Halonic could read.",
      );
    }
    // Names that can't be read never fail the list: the last good ones stay, and an agent without one shows by its id.
    this.#agentNames = agentNamesOf(agents) ?? this.#agentNames;
    // A host without `context` (an older one) says nothing, so the cards read as before.
    keepNewest(this.#contexts, waitContextsOf(context) ?? new Map(), runs);
    // A host without the count (an older one, or one whose count failed) reads as none, so the line stays hidden.
    this.#openProposals = isCount(openProposals) ? openProposals : 0;
    return runs;
  }

  /**
   * The open proposals on the computer, as the waiting list counts them
   * (`inbox.proposals-elsewhere-open`); 0 when it doesn't. Reads the list again.
   */
  async openProposalsElsewhere(): Promise<number> {
    await this.waiting();
    return this.#openProposals;
  }

  agentName(agentId: string): string | undefined {
    return this.#agentNames.get(agentId);
  }

  waitContext(runId: string): InboxWaitContext | undefined {
    return this.#contexts.get(runId);
  }

  async send(
    runId: string,
    event: string,
    payload?: unknown,
    options?: SendOptions,
  ): Promise<RunSummary> {
    // The call or wait step goes along, so the host refuses an answer that came late
    // rather than letting it answer the run's next call or wait step.
    const body = {
      event,
      ...(payload === undefined ? {} : { payload }),
      ...(options?.callId === undefined ? {} : { callId: options.callId }),
      ...(options?.wait === undefined
        ? {}
        : { wait: { state: options.wait.state, since: options.wait.since } }),
    };
    const summary = await ask(
      this.#options,
      `/api/runs/${encodeURIComponent(runId)}/events`,
      "send your answer",
      false,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    if (
      typeof summary !== "object" ||
      summary === null ||
      (summary as { id?: unknown }).id !== runId
    ) {
      throw new KindedError("unavailable", "The computer's answer wasn't the run Halonic sent to.");
    }
    return summary as RunSummary;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    this.#startWatching();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) this.#stopWatching();
    };
  }

  /** Stops reading the list. Disposing twice is fine. */
  async dispose(): Promise<void> {
    this.#disposed = true;
    this.#listeners.clear();
    this.#stopWatching();
  }

  #startWatching(): void {
    if (this.#stopPolling !== undefined || this.#disposed) return;
    const stopTimer = (this.#options.timer ?? systemTimer).every(
      runsPollInterval,
      () => void this.#poll(),
    );
    const stopFocus = this.#options.onFocus?.(() => void this.#poll()) ?? (() => {});
    this.#stopPolling = () => {
      stopTimer();
      stopFocus();
    };
    // What waits now, so the first tick can tell a change.
    void this.#poll();
  }

  #stopWatching(): void {
    this.#stopPolling?.();
    this.#stopPolling = undefined;
    this.#seen = undefined;
    this.#missed = false;
  }

  async #poll(): Promise<void> {
    if (this.#polling) return;
    this.#polling = true;
    try {
      const runs = await this.waiting();
      const seen = runs.map((run) => `${run.id}@${run.lastSeq}`).join(" ");
      const changed = this.#missed || (this.#seen !== undefined && seen !== this.#seen);
      this.#seen = seen;
      this.#missed = false;
      if (changed) for (const listener of [...this.#listeners]) listener();
    } catch {
      // The next poll tries again, and whatever changed meanwhile is told after the next good one.
      // A list that worked before and fails now, such as after a sign-out, is told once, so the
      // Inbox loads, fails and says why over the list it keeps (HAL-13371).
      const told = this.#missed || this.#seen === undefined;
      this.#missed = true;
      if (!told) for (const listener of [...this.#listeners]) listener();
    } finally {
      this.#polling = false;
    }
  }
}
