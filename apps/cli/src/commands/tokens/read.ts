// Reads the workspace's `tokens.yaml` for `halonic tokens list | check`, and
// turns a refusal into the error the user sees: the place and the kind of a
// secret-shaped value, never its text.

import { KindedError } from "@halonicjs/std";
import { readTokens, type TokenDue, tokenDue, tokensFileName } from "@halonicjs/workspace";
import type { CommandContext, CommandInput } from "../../command.ts";
import { plainText } from "../../messages/phrase.ts";
import { tokensMessages } from "../../messages/tokens.ts";
import { openWorkspaceDir } from "../../workspace-dir.ts";

/** What the tokens commands need besides the workspace; tests fix the day. */
export interface TokensSetup {
  /** Today as `YYYY-MM-DD`; by default the computer's local date. */
  readonly today?: () => string;
}

/**
 * Every token in the workspace's `tokens.yaml` with its next due date,
 * soonest first. No file means no tokens.
 *
 * @throws KindedError `invalid_input` when the file can't be read, or holds a secret-shaped value.
 */
export async function workspaceTokenDues(
  input: CommandInput,
  context: CommandContext,
  setup: TokensSetup,
): Promise<readonly TokenDue[]> {
  const workspace = await openWorkspaceDir(input, context);
  const text = await workspace.store.read(tokensFileName);
  if (text === null) return [];
  const read = readTokens(text);
  if (!read.ok) throw refusal(read.error);
  const today = (setup.today ?? localToday)();
  return read.value
    .map((token) => tokenDue(token, today))
    .sort((first, second) => first.daysLeft - second.daysLeft);
}

function refusal(problem: Extract<ReturnType<typeof readTokens>, { ok: false }>["error"]) {
  if (problem.kind === "secret") {
    return new KindedError(
      "invalid_input",
      plainText(tokensMessages.secretShaped(problem.path, problem.shape).phrase),
      { fix: plainText(tokensMessages.secretShapedFix().phrase) },
    );
  }
  const message =
    problem.kind === "yaml"
      ? tokensMessages.badYaml(problem.message)
      : tokensMessages.badShape(problem.path, problem.message);
  return new KindedError("invalid_input", plainText(message.phrase), {
    fix: plainText(tokensMessages.fixFile().phrase),
  });
}

function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
