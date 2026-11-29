// `halonic tokens list` and `halonic tokens check`: thin commands over
// `tokenDue`. `list` shows every token, `check` only those due within 30 days.

import type { TokenDue } from "@halonicjs/workspace";
import type { CommandContext, CommandInput, CommandResult } from "../../command.ts";
import { exitCode } from "../../exit-code.ts";
import type { Phrase } from "../../messages/phrase.ts";
import { tokensMessages } from "../../messages/tokens.ts";
import { printable } from "../../output/printable.ts";
import { type TokensSetup, workspaceTokenDues } from "./read.ts";

/** Every token with its next due date, soonest first. */
export async function listTokens(
  input: CommandInput,
  context: CommandContext,
  setup: TokensSetup,
): Promise<CommandResult> {
  const dues = await workspaceTokenDues(input, context, setup);
  return {
    exitCode: exitCode.ok,
    lines: dues.length === 0 ? [tokensMessages.noTokens().phrase] : dues.map(dueLine),
    json: { tokens: dues.map(dueJson) },
  };
}

/**
 * The tokens due within 30 days, soonest first. It exits 1 when one needs a
 * review, so a routine or a script can tell.
 */
export async function checkTokens(
  input: CommandInput,
  context: CommandContext,
  setup: TokensSetup,
): Promise<CommandResult> {
  const due = (await workspaceTokenDues(input, context, setup)).filter(
    (entry) => entry.level !== "ok",
  );
  const needsReview = due.some((entry) => entry.level === "review");
  return {
    exitCode: needsReview ? exitCode.failed : exitCode.ok,
    lines: due.length === 0 ? [tokensMessages.nothingDue().phrase] : due.map(dueLine),
    json: { tokens: due.map(dueJson) },
  };
}

function dueLine(due: TokenDue): Phrase {
  const reason = due.reason === "expires" ? "expires" : "review";
  return tokensMessages.token(
    printable(due.token.name),
    printable(due.token.provider),
    due.dueOn,
    reason,
    due.level,
  ).phrase;
}

function dueJson(due: TokenDue) {
  return {
    ...due.token,
    dueOn: due.dueOn,
    reason: due.reason,
    daysLeft: due.daysLeft,
    level: due.level,
  };
}
