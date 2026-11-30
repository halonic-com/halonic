import { isActionKeptName } from "@halonicjs/events";
import type {
  ActionKeptPlaceholder,
  ActionKeptRef,
  ActionListPick,
  ActionValue,
} from "@halonicjs/ports";
import { assert } from "@halonicjs/std";
import type { CallStep, CheckStep, KeptRef, Step } from "./stepper-types.ts";

const placeholderName = /^[A-Za-z][A-Za-z0-9_]*$/;
const listName = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Checks that `ref` names a field an earlier `check` or `call` step of the same definition keeps,
 * so the shell has an answer of its own to take it from.
 */
export function assertKeptRef(
  steps: readonly Step[],
  number: number,
  ref: KeptRef,
  where: string,
): void {
  const named = `step ${ref.step}'s ${ref.field}`;
  assert(
    Number.isInteger(ref.step) && ref.step >= 1 && ref.step < number,
    `${where}: ${named} isn't an earlier step`,
  );
  const source = steps[ref.step - 1];
  assert(
    source?.kind === "check" || source?.kind === "call",
    `${where}: ${named} isn't a check or a call`,
  );
  assert(source.keep.includes(ref.field), `${where}: ${named} isn't a field that step keeps`);
}

/** Whether a pattern is anchored at both ends and one JavaScript reads. */
function isAnchoredPattern(pattern: string): boolean {
  if (!pattern.startsWith("^") || !pattern.endsWith("$") || pattern.length < 3) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    // An unreadable pattern is a bug in the definition, which the caller reports by name.
    return false;
  }
}

/**
 * The rules of a source check that the shell can check on the same answer: fixed values and other
 * steps' kept fields. A rule with `equalsParameter` compares with a request value, which the page
 * sends, so it stays with the stepper's gate.
 */
function rulesOf(source: Step | undefined): Pick<ActionKeptPlaceholder, "equals" | "equalsKept"> {
  if (source?.kind !== "check") return {};
  const equals: Record<string, ActionValue> = {};
  const equalsKept: Record<string, ActionKeptRef> = {};
  for (const rule of source.requires ?? []) {
    if ("equals" in rule) equals[rule.name] = rule.equals;
    if ("equalsKept" in rule) equalsKept[rule.name] = { ...rule.equalsKept };
  }
  return {
    ...(Object.keys(equals).length === 0 ? {} : { equals }),
    ...(Object.keys(equalsKept).length === 0 ? {} : { equalsKept }),
  };
}

/**
 * A call step's `keptPlaceholders`, as the shell's route list holds them: each name not a
 * parameter, taken from a field an earlier `check` or `call` keeps, with an anchored pattern, and
 * used in the path or the target. Each carries its source check's fixed and kept-field rules, so
 * the shell won't use the value unless the same answer met them.
 *
 * @param parameters - the definition's parameter names
 * @param used - the names in the step's path and target
 * @throws Error naming the step and the name when any of that doesn't hold
 */
export function keptPlaceholdersOf(
  steps: readonly Step[],
  number: number,
  step: CallStep,
  parameters: ReadonlySet<string>,
  used: ReadonlySet<string>,
  where: string,
): Record<string, ActionKeptPlaceholder> | undefined {
  if (step.kept === undefined) return undefined;
  const kept: Record<string, ActionKeptPlaceholder> = {};
  for (const [name, placeholder] of Object.entries(step.kept)) {
    assert(placeholderName.test(name), `${where}: kept {${name}} isn't a placeholder name`);
    assert(!parameters.has(name), `${where}: kept {${name}} is also a parameter`);
    assert(used.has(name), `${where}: kept {${name}} isn't in the path or the target`);
    assertKeptRef(steps, number, placeholder, where);
    assert(
      isAnchoredPattern(placeholder.pattern),
      `${where}: kept {${name}} needs an anchored pattern (^…$) that parses`,
    );
    const { step: source, field, pattern } = placeholder;
    kept[name] = { step: source, field, pattern, ...rulesOf(steps[source - 1]) };
  }
  return kept;
}

/**
 * A check's list pick as its route holds it: the list a plain top-level name and the field one the
 * check keeps. The caller adds the placeholder, a parameter, to the route's placeholders.
 *
 * @throws Error naming the step when any of that doesn't hold
 */
export function pickOf(step: CheckStep, where: string): ActionListPick | undefined {
  const { pick } = step;
  if (pick === undefined) return undefined;
  assert(listName.test(pick.list), `${where}: pick list "${pick.list}" isn't a plain name`);
  assert(
    isActionKeptName(pick.field) && step.keep.includes(pick.field),
    `${where}: pick field "${pick.field}" isn't a kept field`,
  );
  assert(pick.reason.trim() !== "", `${where}: pick needs a reason`);
  return { list: pick.list, field: pick.field, placeholder: pick.placeholder };
}
