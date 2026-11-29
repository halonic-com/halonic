import { deniedVariables } from "./paperclip-parameters.ts";

// Kept apart from the parameters file, which the Paperclip steppers' source hashes cover.

/**
 * Whether `name` is on row C5's deny list (`deniedVariables`), in any case: Windows reads
 * variable names without case, and a hire's or a join's variables never pass the stepper's
 * name pattern first. Every approve that sets a variable for an agent checks it
 * (`action-catalog.denied-variable-check`).
 *
 * @example
 * isDeniedVariable("node_options"); // true
 */
export function isDeniedVariable(name: string): boolean {
  const upper = name.toUpperCase();
  return (
    deniedVariables.exact.some((exact) => upper === exact) ||
    deniedVariables.prefixes.some((prefix) => upper.startsWith(prefix)) ||
    deniedVariables.suffixes.some((suffix) => upper.endsWith(suffix))
  );
}
