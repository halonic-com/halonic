import { deniedVariables } from "./paperclip-parameters.ts";

// Kept apart from the parameters file, which the Paperclip steppers' source hashes cover.

// A shell can't set any other name, so one only reaches an agent to be read by a program, such as
// bash's `BASH_FUNC_git%%` or the `cc` crate's `CC_x86_64-unknown-linux-gnu`.
const plainIdentifier = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Whether `name` is on row C5's deny list (`deniedVariables`), in any case, or isn't a plain
 * identifier: Windows reads variable names without case, and a hire's or a join's variables never
 * pass the stepper's name pattern first. Every approve that sets a variable for an agent checks it
 * (`action-catalog.denied-variable-check`).
 *
 * @example
 * isDeniedVariable("node_options"); // true
 */
export function isDeniedVariable(name: string): boolean {
  if (!plainIdentifier.test(name)) {
    return true;
  }
  const upper = name.toUpperCase();
  return (
    deniedVariables.exact.some((exact) => upper === exact) ||
    deniedVariables.prefixes.some((prefix) => upper.startsWith(prefix)) ||
    deniedVariables.suffixes.some((suffix) => upper.endsWith(suffix))
  );
}
