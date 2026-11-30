import { isDeniedVariable } from "./denied-variables.ts";
import { allowedVariableEndings } from "./paperclip-parameters.ts";

// Kept apart from the parameters file, which the Paperclip steppers' source hashes cover.

/**
 * The plain settings a hire's or a join's variables may set besides keys: time zone, language,
 * log level, colour and CI mode, none of which can redirect traffic, run code or point anywhere
 * (Liam's plan OK on HAL-22006). A model belongs in the adapter's config, and a base URL redirects.
 */
export const plainAgentSettings = [
  "TZ",
  "LANG",
  "LC_ALL",
  "LOG_LEVEL",
  "NO_COLOR",
  "FORCE_COLOR",
  "CI",
] as const;

/**
 * Whether a hire's or a join's variable `name` is allowed (`action-catalog.agent-variable-check`):
 * it ends like a key, as a bound secret's variable must, or it is one of the
 * {@link plainAgentSettings}, in any case, and it is not on row C5's deny list either. A deny
 * list alone kept missing new kinds of names (HAL-21995), so the deny list is the second check.
 *
 * @example
 * isAllowedAgentVariable("ACME_API_KEY"); // true
 * isAllowedAgentVariable("ACME_REGION"); // false
 * isAllowedAgentVariable("PAPERCLIP_API_KEY"); // false
 */
export function isAllowedAgentVariable(name: string): boolean {
  if (isDeniedVariable(name)) {
    return false;
  }
  const upper = name.toUpperCase();
  return (
    allowedVariableEndings.some((ending) => upper.endsWith(ending)) ||
    plainAgentSettings.some((setting) => upper === setting)
  );
}
