import { type AppRuleAnswer, type CallAppRules, callAppRulesWasm } from "./app-rules-wasm.ts";

/** An answer from `app-rules.wasm` that isn't one: the module and this package disagree. */
export class AppRulesError extends Error {
  override readonly name = "AppRulesError";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAnswer(value: unknown): value is AppRuleAnswer {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  if (keys[0] === "ok") return true;
  const refused = value["refused"];
  return (
    isRecord(refused) &&
    typeof refused["kind"] === "string" &&
    typeof refused["message"] === "string"
  );
}

/**
 * Asks the app's rules (`halonic-app-rules`, the same code the desktop shell
 * runs natively) one question: plain data in, plain data out. `rule` is the
 * rule's name, such as `check_workspace_name`, and `args` its arguments; see
 * the crate's `src/json_call` for each rule's shape. A malformed request
 * answers a `bad_request` refusal.
 *
 * @throws {AppRulesError} when the module answers something that isn't an answer.
 */
export function callAppRule(
  rule: string,
  args: Readonly<Record<string, unknown>>,
  call: CallAppRules = callAppRulesWasm,
): AppRuleAnswer {
  const text = call(JSON.stringify({ rule, args }));
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch (error) {
    throw new AppRulesError(`app-rules.wasm answered ${rule} with text that isn't JSON`, {
      cause: error,
    });
  }
  if (!isAnswer(answer)) {
    throw new AppRulesError(`app-rules.wasm answered ${rule} with neither ok nor refused`);
  }
  return answer;
}
