// An `action.run` that names no action gets a sentence that lists the
// actions (HAL-18193), instead of the schema library's "Invalid
// discriminator value", which reads like a stack trace.
import type { Issue } from "@halonicjs/schema-kit";
import { findSecretShape } from "@halonicjs/std";
import { TOOL_ACTIONS } from "./actions.ts";

/*
 * Only a value shaped like an action name, and not shaped like a key, is
 * repeated in the message: messages never repeat a key.
 */
const ACTION_NAME_SHAPE = /^[a-z][a-z0-9-]{0,30}\.[a-z][a-z0-9-]{0,30}$/u;

/** The words for an unknown action; they wait on the board's copy check like the others. */
function unknownActionWords(run: unknown): string {
  const list = `A tool can use ${Object.keys(TOOL_ACTIONS).join(", ")}.`;
  if (run === undefined) return `This action has no run. ${list}`;
  const named =
    typeof run === "string" && ACTION_NAME_SHAPE.test(run) && findSecretShape(run) === undefined
      ? run
      : "This";
  return `${named} isn't an action Halonic has. ${list}`;
}

/** The value of `action.run` in the data the schema got, if any. */
function runOf(data: unknown): unknown {
  if (typeof data !== "object" || data === null || !("action" in data)) return undefined;
  const { action } = data;
  return typeof action === "object" && action !== null && "run" in action ? action.run : undefined;
}

/**
 * Rewords the schema's refusal of an unknown `action.run`: its own code,
 * `invalid_value`, and a sentence that names the action and lists the ones
 * there are. Every other issue is kept as it is.
 *
 * @param issues - the schema's issues, after the shared wording
 * @param data - the data the schema got
 * @returns the issues, with an unknown action reworded
 */
export function wordUnknownAction(issues: readonly Issue[], data: unknown): Issue[] {
  return issues.map((issue) => {
    const [first, second, ...rest] = issue.path;
    if (
      issue.code !== "invalid_union" ||
      first !== "action" ||
      second !== "run" ||
      rest.length > 0
    ) {
      return issue;
    }
    return { code: "invalid_value", path: issue.path, message: unknownActionWords(runOf(data)) };
  });
}
