// The daily tokens check's reports, as the Inbox's notices (HAL-21509, scope of HAL-3191): the
// page's engine runs `TokensRoutine` on its tick and saves each report here; the Inbox's notices
// read the latest one. The routine reports once a UTC day for every host of the workspace, so the
// report is kept on this device: a window opened later that day still shows it.

import type { TokensReport } from "@halonicjs/app";
import type { TokenNotice } from "@halonicjs/studio-feature-inbox/api";
import type { DismissalStorage } from "./workspace-notices.ts";

/**
 * The latest tokens report of one workspace folder, kept in the window's storage. Storage that
 * can't be read or written keeps the report for this session only.
 *
 * @example
 * const reports = new TokenReports(storageOf(window), location);
 * reports.save(report); // from the engine's `TokensRoutine`
 * tokenNotices(reports.latest());
 */
export class TokenReports {
  readonly #storage: DismissalStorage | undefined;
  readonly #key: string;
  readonly #listeners = new Set<() => void>();
  #session: TokensReport | undefined;

  constructor(storage: DismissalStorage | undefined, location: string) {
    this.#storage = storage;
    this.#key = `halonic.inbox-tokens-report:${location}`;
  }

  /** Keeps `report` as the latest one and calls the listeners. */
  save(report: TokensReport): void {
    this.#session = report;
    try {
      this.#storage?.setItem(this.#key, JSON.stringify(report));
    } catch {
      // Kept for this session only.
    }
    for (const listener of [...this.#listeners]) listener();
  }

  /** The latest report, from this window or another on the same folder; `undefined` with none. */
  latest(): TokensReport | undefined {
    try {
      const stored = this.#storage?.getItem(this.#key);
      if (stored !== null && stored !== undefined) return JSON.parse(stored) as TokensReport;
    } catch {
      // Falls back on this session's report.
    }
    return this.#session;
  }

  /** Calls `listener` whenever a report is saved; returns a function that stops it. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

/**
 * The Inbox's notices for a tokens report: one per token due, the soonest first, or one saying
 * the file was refused. A report from before `today` (`YYYY-MM-DD`) counts its days from today.
 */
export function tokenNotices(report: TokensReport | undefined, today: string): TokenNotice[] {
  if (report === undefined) return [];
  const at = `${report.day}T00:00:00.000Z`;
  if (report.kind === "refused") {
    return [
      {
        kind: "token-due",
        key: `token-due:refused:${report.day}`,
        at,
        title: "tokens.yaml couldn't be read, so no token was checked",
      },
    ];
  }
  return report.due.map((entry) => ({
    kind: "token-due",
    key: `token-due:${entry.token.name}:${entry.dueOn}`,
    at,
    title: dueTitle(entry.token.name, entry.reason, daysBetween(today, entry.dueOn)),
  }));
}

function dueTitle(name: string, reason: "expires" | "review", daysLeft: number): string {
  const what = reason === "expires" ? "expires" : "is due for review";
  const passed = reason === "expires" ? "expired" : "was due for review";
  if (daysLeft === 0) return `Token ${name} ${what} today`;
  if (daysLeft < 0) return `Token ${name} ${passed} ${dayCount(-daysLeft)} ago`;
  return `Token ${name} ${what} in ${dayCount(daysLeft)}`;
}

function dayCount(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
