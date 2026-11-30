import { defaultCurrency } from "@halonicjs/app";
import type { RunSummary } from "@halonicjs/events";
import { KindedError } from "@halonicjs/std";
import type { WorkspaceNoticesRuns } from "../inbox/workspace-notices.ts";
import type { PageFetch } from "./served-inbox-runs.ts";
import { type PollTimer, runsPollInterval, systemTimer } from "./workspace-runs.ts";

/** What {@link ServedNoticeRuns} needs. */
export interface ServedNoticeRunsOptions {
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

/** What the last readable list said about the workspace. */
interface NoticeNames {
  readonly routines: ReadonlyMap<string, string>;
  readonly workflows: ReadonlyMap<string, string>;
  readonly monthly: number | undefined;
  readonly currency: string | undefined;
  readonly monthSpent: number | undefined;
}

/** By key, the names of an object of names; a Map, so a key such as `constructor` is only a key. */
function namesOf(value: unknown): ReadonlyMap<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return new Map();
  return new Map(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function numberOf(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Whether `value` is a run summary the notices can read. */
function isEndedSummary(value: unknown): value is RunSummary {
  if (typeof value !== "object" || value === null) return false;
  const run = value as { id?: unknown; status?: unknown; startedAt?: unknown; endedAt?: unknown };
  return (
    typeof run.id === "string" &&
    typeof run.status === "string" &&
    typeof run.startedAt === "string" &&
    typeof run.endedAt === "string"
  );
}

/**
 * The served workspace's runs as the Inbox's Notices read them (requirement
 * `studio.served-notices`): `GET /api/notice-runs` on the page's own address and session gives
 * the routine runs that failed or finished lately and the budget stops, the names of their
 * routines and workflows, and the monthly budget with this month's spend, which the computer sums
 * because the list carries fewer runs than a busy month has.
 *
 * A computer that answers 404, on a Halonic from before the list, has no notices.
 *
 * While anyone listens, the list is read again every 10 s and when the window comes to the front,
 * and listeners hear only when it changed. A list that can't be read fails the Notices section,
 * which says the computer isn't answering, in the desktop's approved words.
 *
 * @example
 * new WorkspaceNotices({ runs: new ServedNoticeRuns({ fetch }), storage, location, now });
 */
export class ServedNoticeRuns implements WorkspaceNoticesRuns {
  readonly #options: ServedNoticeRunsOptions;
  readonly #listeners = new Set<() => void>();
  #names: NoticeNames = {
    routines: new Map(),
    workflows: new Map(),
    monthly: undefined,
    currency: undefined,
    monthSpent: undefined,
  };
  #stopPolling: (() => void) | undefined;
  /** What the last poll read, so the next one tells only a change; `undefined` before the first. */
  #seen: string | undefined;
  #polling = false;
  #disposed = false;

  constructor(options: ServedNoticeRunsOptions) {
    this.#options = options;
  }

  async list(): Promise<readonly { readonly summary: RunSummary }[]> {
    const body = (await this.#read()) as Record<string, unknown> | null;
    const { runs, names, budget } = body ?? {};
    if (!Array.isArray(runs) || !runs.every(isEndedSummary)) {
      throw new KindedError(
        "internal",
        "The computer's notices list wasn't one Halonic could read.",
      );
    }
    const { routines, workflows } = (names ?? {}) as Record<string, unknown>;
    const { monthly, currency, monthSpent } = (budget ?? {}) as Record<string, unknown>;
    this.#names = {
      routines: namesOf(routines),
      workflows: namesOf(workflows),
      monthly: numberOf(monthly),
      currency: typeof currency === "string" ? currency : undefined,
      monthSpent: numberOf(monthSpent),
    };
    return runs.map((summary) => ({ summary }));
  }

  routine(key: string): { readonly name: string } | undefined {
    const name = this.#names.routines.get(key);
    return name === undefined ? undefined : { name };
  }

  workflow(hubId: string, workflowId: string): { readonly name: string } | undefined {
    const name = this.#names.workflows.get(`${hubId}/${workflowId}`);
    return name === undefined ? undefined : { name };
  }

  monthlyBudget(): number | undefined {
    return this.#names.monthly;
  }

  currency(): string {
    return this.#names.currency ?? defaultCurrency;
  }

  monthSpent(): number | undefined {
    return this.#names.monthSpent;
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

  /**
   * The list's body. Every failure is `internal`, so the section says the computer isn't
   * answering in its own words rather than a sentence no copy check has seen; the cause stays on it.
   */
  async #read(): Promise<unknown> {
    const signal = AbortSignal.timeout(this.#options.timeoutMs ?? requestTimeout);
    try {
      const response = await this.#options.fetch("/api/notice-runs", { signal });
      // A computer on an older Halonic has no notices list: the phone shows none, as before.
      if (response.status === 404) return { runs: [] };
      if (!response.ok) throw new Error(`GET /api/notice-runs answered ${response.status}`);
      return await response.json();
    } catch (cause) {
      throw new KindedError("internal", "The computer's notices list couldn't be read.", { cause });
    }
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
    // What the list says now, so the first tick can tell a change.
    void this.#poll();
  }

  #stopWatching(): void {
    this.#stopPolling?.();
    this.#stopPolling = undefined;
    this.#seen = undefined;
  }

  async #poll(): Promise<void> {
    if (this.#polling) return;
    this.#polling = true;
    try {
      const runs = await this.list();
      const seen = JSON.stringify([
        runs.map(({ summary }) => `${summary.id}@${summary.lastSeq}`),
        this.#names.monthly,
        this.#names.monthSpent,
      ]);
      // The first read sets what was seen: whoever subscribed has just read the list itself.
      const changed = this.#seen !== undefined && this.#seen !== seen;
      this.#seen = seen;
      if (changed) for (const listener of [...this.#listeners]) listener();
    } catch {
      // A failed poll tells the listeners, so the section reads again and says the computer isn't answering.
      const told = this.#seen === "failed";
      this.#seen = "failed";
      if (!told) for (const listener of [...this.#listeners]) listener();
    } finally {
      this.#polling = false;
    }
  }
}
