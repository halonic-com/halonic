import type { ActionRisk } from "@halonicjs/ports";
import { assert } from "@halonicjs/std";

// The characters `has_hidden_characters` in the shell's `action-send` crate refuses: Rust's `is_control` is `Cc`.
const hiddenCharacter = /[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const placeholderName = /^[A-Za-z][A-Za-z0-9_]*$/;

function assertText(text: string, template: string, where: string): void {
  assert(
    !text.includes("}") && !hiddenCharacter.test(text),
    `${where}: the target \`${template}\` has a stray \`}\` or a hidden character`,
  );
}

/**
 * Checks a target template as the shell's `parse_target` (`action-send`'s
 * `target.rs`) reads it, with the same wording: text with `{name}` parts, each
 * one of `names` (the route's placeholders and text body fields), at least one
 * of them, and no stray `}` or hidden character.
 */
function assertTarget(template: string, names: ReadonlySet<string>, where: string): void {
  let rest = template;
  let named = false;
  while (rest !== "") {
    const start = rest.indexOf("{");
    if (start === -1) {
      assertText(rest, template, where);
      break;
    }
    assertText(rest.slice(0, start), template, where);
    const after = rest.slice(start + 1);
    const end = after.indexOf("}");
    assert(end !== -1, `${where}: the target \`${template}\` has an unclosed \`{\``);
    const name = after.slice(0, end);
    assert(
      placeholderName.test(name) && names.has(name),
      `${where}: \`{${name}}\` in the target \`${template}\` isn't one of the route's placeholders or text body fields`,
    );
    named = true;
    rest = after.slice(end + 1);
  }
  assert(named, `${where}: the target \`${template}\` names no placeholder`);
}

/**
 * Refuses a call whose path placeholder has the same name as one of its text body fields, as the
 * shell's route list does (`routes.rs`): the page sends the two values apart, so they could differ,
 * and the target the user types would name only one of them (Liam's review of #6974, HAL-21212). A
 * constant body field may share a placeholder's name, such as a label's `name`, since the page never
 * sends it and a target can't name it.
 *
 * @throws Error naming the step and the field
 */
export function assertNoSharedName(
  placeholders: readonly string[],
  textFields: readonly string[],
  where: string,
): void {
  const shared = textFields.find((name) => placeholders.includes(name));
  assert(shared === undefined, `${where}: {${shared}} is both a placeholder and a text body field`);
}

/**
 * A call route's target, as the shell's route list takes it: an
 * `irreversible` call must have one and no other call may. `names` are what
 * it may name: the route's placeholders and its text body fields, such as a
 * new repository's `name` in the body of `POST /orgs/{owner}/repos`.
 *
 * @throws Error when the risk and the target don't fit together, or the
 *   template isn't one the shell's `parse_target` reads
 */
export function callTargetOf(
  target: string | undefined,
  risk: ActionRisk,
  names: ReadonlySet<string>,
  where: string,
): string | undefined {
  if (risk !== "irreversible") {
    assert(target === undefined, `${where}: only an irreversible call has a target`);
    return undefined;
  }
  assert(target !== undefined, `${where}: an irreversible call needs a target`);
  assertTarget(target, names, where);
  return target;
}
