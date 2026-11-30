import type { ActionFindValue } from "@halonicjs/ports";
import { assert } from "@halonicjs/std";

// A top-level field name, as the shell's `is_name` (`action-send`'s `template.rs`) reads it.
const fieldName = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
// The characters `has_hidden_characters` in the shell's `action-send` crate refuses.
const hiddenCharacter = /[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

/** The most fields a `find` compares, as the shell's `find.rs` allows. */
const maxFindFields = 4;
/** The most characters in a `find` text, as the shell's `find.rs` allows. */
const maxFindTextLength = 100;

function isFindValue(value: unknown): value is ActionFindValue {
  if (typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isSafeInteger(value);
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxFindTextLength &&
    !value.includes("{") &&
    !value.includes("}") &&
    !hiddenCharacter.test(value)
  );
}

/**
 * Checks a check step's `find` as the shell's route list reads it (`action-send`'s `find.rs`): 1
 * to 4 top-level field names, each with a constant text (1 to 100 characters, no `{`, `}` or hidden
 * character, so never a placeholder), a whole number or a boolean (Liam's conditions on HAL-22378).
 *
 * @throws Error naming the step when the shell's route list would refuse it
 */
export function assertCheckFind(find: Readonly<Record<string, unknown>>, where: string): void {
  const entries = Object.entries(find);
  assert(
    entries.length > 0 && entries.length <= maxFindFields,
    `${where}: find needs 1 to ${maxFindFields} fields`,
  );
  for (const [name, value] of entries) {
    assert(fieldName.test(name), `${where}: find "${name}" isn't a top-level field name`);
    assert(
      isFindValue(value),
      `${where}: find ${name} needs a constant text, whole number or boolean`,
    );
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The item of a list answer a check with `find` keeps from: the first object whose own top-level
 * fields equal every `find` value, compared strictly, so `"1"` never matches `1`. `undefined` when
 * the answer isn't a list or no item matches. The shell's `find_item` takes the same cases
 * (`src/golden/check-find-cases.json`), so the two can't drift apart.
 *
 * @example
 * findListItem([{ name: "dev" }, { name: "main", enforcement: "active" }], { name: "main" });
 * // => { name: "main", enforcement: "active" }
 */
export function findListItem(
  answer: unknown,
  find: Readonly<Record<string, ActionFindValue>>,
): Record<string, unknown> | undefined {
  if (!Array.isArray(answer)) return undefined;
  const wanted = Object.entries(find);
  return answer.find(
    (item): item is Record<string, unknown> =>
      isPlainObject(item) &&
      wanted.every(([name, value]) => Object.hasOwn(item, name) && item[name] === value),
  );
}
