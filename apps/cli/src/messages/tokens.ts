import type { TokenDueLevel } from "@halonicjs/workspace";
import { dayAndMonth } from "./dates.ts";
import { defineMessages } from "./define.ts";
import { markPart, phrase } from "./phrase.ts";

/**
 * The sentences of `halonic tokens list | check`. A token's value is never in
 * a sentence: `tokens.yaml` holds none, and a file that looks like it does is
 * refused naming only the place and the kind.
 */
export const tokensMessages = defineMessages("tokens", {
  summary: () => phrase`List the workspace's tokens and check which need a review`,
  listSummary: () => phrase`List the tokens in tokens.yaml with their next due date`,
  checkSummary: () => phrase`Show the tokens due for a notice or a review`,
  /** What `tokens` was doing, for "✕ Couldn't read the tokens of acme: …". */
  action: (workspace: string) => phrase`read the tokens of ${workspace}`,

  noTokens: () => phrase`No tokens are listed in tokens.yaml.`,
  nothingDue: () => phrase`${markPart("done")} No token is due in the next 30 days.`,
  /** One token: its name, provider, why and when it's due, and how near: "review due 3 Dec 2026". */
  token: (
    name: string,
    provider: string,
    dueOn: string,
    reason: TokenDueReason,
    level: TokenDueLevel,
  ) =>
    phrase`${levelMark(level)} ${name} (${provider}): ${reasonWords(reason)} ${dateInWords(dueOn)}${levelWords(level)}`,

  secretShaped: (line: number, shape: string) =>
    phrase`tokens.yaml holds what looks like a secret (${shape}) on line ${String(line)}.`,
  secretShapedFix: () =>
    phrase`tokens.yaml lists metadata only. Remove the value and keep it in the keychain or a secret store.`,
  badShape: (path: string, message: string) => phrase`tokens.yaml: ${path} ${message}.`,
  badYaml: (message: string, line?: number) =>
    line === undefined
      ? phrase`tokens.yaml can't be read: ${message}.`
      : phrase`tokens.yaml can't be read on line ${String(line)}: ${message}.`,
  fixFile: () => phrase`Fix tokens.yaml, then run the command again.`,
});

/** Why a token is due: it expires, or its scheduled review comes up. */
export type TokenDueReason = "expires" | "review";

function reasonWords(reason: TokenDueReason): string {
  return reason === "expires" ? "expires" : "review due";
}

/** "3 Dec 2026": the year too, since a due date can be next year. */
function dateInWords(isoDate: string): string {
  return `${dayAndMonth(isoDate)} ${isoDate.slice(0, 4)}`;
}

function levelMark(level: TokenDueLevel) {
  if (level === "review") return markPart("failed");
  if (level === "notice") return markPart("needsYou");
  return markPart("done");
}

function levelWords(level: TokenDueLevel): string {
  if (level === "review") return ", needs review";
  if (level === "notice") return ", review soon";
  return "";
}
