// The daily tokens check (HAL-21428, scope of HAL-3191): once a day it reads
// the workspace's `tokens.yaml` and reports each token due for a notice (30
// days) or a review (7 days), as `halonic tokens check` does by hand. It runs
// beside the routine scheduler, on the same ticks, since no workflow step
// reads workspace files; the host turns its reports into inbox items.

import type { Clock, Coordination } from "@halonicjs/ports";
import {
  readTokens,
  type TokenDue,
  type TokensProblem,
  tokenDue,
  tokensFileName,
} from "@halonicjs/workspace";
import { tokensCheckedKey } from "./routine-ids.ts";

/** What one day's check found. */
export type TokensReport =
  | { readonly kind: "due"; readonly day: string; readonly due: readonly TokenDue[] }
  | { readonly kind: "refused"; readonly day: string; readonly problem: TokensProblem };

/** What {@link TokensRoutine} needs from its host. */
export interface TokensRoutineOptions {
  /** Names the workspace for as long as it exists, the same on every host (never a path). */
  workspaceId: string;
  /** The text of a file at the workspace root, or `null` when there is none. */
  readFile: (name: string) => Promise<string | null>;
  /** Gives "the day": its UTC date, so hosts in different zones agree on it. */
  clock: Clock;
  /** Keeps the last day checked, shared by every host of the workspace and kept across restarts. */
  coordination: Coordination;
  /** Where a day's findings go; called only when there is something to say. */
  report: (report: TokensReport) => void | Promise<void>;
}

/**
 * The tokens check, run at most once a UTC day per workspace: the first tick
 * of a day reads `tokens.yaml`, later ticks that day do nothing, on this host
 * or another. A workspace without the file, or whose tokens are all fine,
 * gets no report. The day is kept in `Coordination` only once the read and
 * the report are done, so if either throws the next tick tries again. A tick
 * that comes while this routine's last one still runs does nothing, so one
 * host never reports twice; two hosts ticking at the same moment may both
 * report, and only one marks the day.
 *
 * @example
 * const tokens = new TokensRoutine({ workspaceId, readFile, clock, coordination, report: toInbox });
 * await tokens.onTick();
 */
export class TokensRoutine {
  readonly #options: TokensRoutineOptions;
  #running = false;

  constructor(options: TokensRoutineOptions) {
    this.#options = options;
  }

  /** Runs the check if it hasn't run on the clock's UTC day yet and no tick of this routine still runs. */
  async onTick(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    try {
      await this.#checkOnce();
    } finally {
      this.#running = false;
    }
  }

  async #checkOnce(): Promise<void> {
    const { clock, coordination, workspaceId } = this.#options;
    const day = clock.now().toISOString().slice(0, 10);
    const key = tokensCheckedKey(workspaceId);
    const checked = await coordination.read(key);
    if (checked === day) return;
    const report = await this.#check(day);
    if (report !== undefined) await this.#options.report(report);
    await coordination.compareAndSet(key, checked, day);
  }

  async #check(day: string): Promise<TokensReport | undefined> {
    const text = await this.#options.readFile(tokensFileName);
    if (text === null) return undefined;
    const read = readTokens(text);
    if (!read.ok) return { kind: "refused", day, problem: read.error };
    const due = read.value
      .map((token) => tokenDue(token, day))
      .filter((entry) => entry.level !== "ok")
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return due.length === 0 ? undefined : { kind: "due", day, due };
  }
}
