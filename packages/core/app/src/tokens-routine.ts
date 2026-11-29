// The daily tokens check (HAL-21428, scope of HAL-3191): once a day it reads
// the workspace's `tokens.yaml` and reports each token due for a notice (30
// days) or a review (7 days), as `halonic tokens check` does by hand. It runs
// beside the routine scheduler, on the same ticks, since no workflow step
// reads workspace files; the host turns its reports into inbox items.

import {
  readTokens,
  type TokenDue,
  type TokensProblem,
  tokenDue,
  tokensFileName,
} from "@halonicjs/workspace";

/** What one day's check found. */
export type TokensReport =
  | { readonly kind: "due"; readonly day: string; readonly due: readonly TokenDue[] }
  | { readonly kind: "refused"; readonly day: string; readonly problem: TokensProblem };

/** What {@link TokensRoutine} needs from its host. */
export interface TokensRoutineOptions {
  /** The text of a file at the workspace root, or `null` when there is none. */
  readFile: (name: string) => Promise<string | null>;
  /** The day (`YYYY-MM-DD`) of a tick's time, in the zone the routines use. */
  dayOf: (at: string) => string;
  /** Where a day's findings go; called only when there is something to say. */
  report: (report: TokensReport) => void | Promise<void>;
}

/**
 * The tokens check, run at most once a day: the first tick of a day reads
 * `tokens.yaml`, later ticks that day do nothing. A workspace without the
 * file, or whose tokens are all fine, gets no report.
 *
 * @example
 * const tokens = new TokensRoutine({ readFile, dayOf, report: toInbox });
 * await tokens.onTick("2026-11-29T08:00:00Z");
 */
export class TokensRoutine {
  readonly #options: TokensRoutineOptions;
  #lastDay: string | undefined;

  constructor(options: TokensRoutineOptions) {
    this.#options = options;
  }

  /** Runs the check if it hasn't run on `at`'s day yet. */
  async onTick(at: string): Promise<void> {
    const day = this.#options.dayOf(at);
    if (day === this.#lastDay) return;
    this.#lastDay = day;
    const report = await this.#check(day);
    if (report !== undefined) await this.#options.report(report);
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
