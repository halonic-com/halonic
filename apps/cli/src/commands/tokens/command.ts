import type { CliCommand } from "../../command.ts";
import { tokensMessages } from "../../messages/tokens.ts";
import { printable } from "../../output/printable.ts";
import { dirOption, workspaceDir } from "../../workspace-dir.ts";
import { checkTokens, listTokens } from "./list.ts";
import type { TokensSetup } from "./read.ts";

/**
 * `halonic tokens`, with the setup passed in so tests can fix the day.
 * Without a subcommand it lists the tokens.
 */
export function tokensCommandWith(setup: TokensSetup): CliCommand {
  const action: CliCommand["action"] = (input, context) =>
    tokensMessages.action(printable(workspaceDir(input, context.cwd).name));
  return {
    name: "tokens",
    usage: "[--dir <folder>]",
    summary: tokensMessages.summary(),
    action,
    options: { dir: dirOption },
    subcommands: [
      {
        name: "list",
        usage: "[--dir <folder>]",
        summary: tokensMessages.listSummary(),
        action,
        options: { dir: dirOption },
        run: (input, context) => listTokens(input, context, setup),
      },
      {
        name: "check",
        usage: "[--dir <folder>]",
        summary: tokensMessages.checkSummary(),
        action,
        options: { dir: dirOption },
        run: (input, context) => checkTokens(input, context, setup),
      },
    ],
    run: (input, context) => listTokens(input, context, setup),
  };
}

/** `halonic tokens`: the workspace's tokens from tokens.yaml and when each is due (HAL-17826). */
export const tokensCommand: CliCommand = tokensCommandWith({});
