import { isDeniedVariable } from "./denied-variables.ts";
import { allowedVariableEndings } from "./paperclip-parameters.ts";

// Kept apart from the parameters file, which the Paperclip steppers' source hashes cover.

/**
 * The plain settings a hire's or a join's variables may set besides keys: time zone, language,
 * log level, colour and CI mode, none of which can redirect traffic or run code (Liam's plan OK
 * on HAL-22006). A model belongs in the adapter's config, and a base URL redirects. Each takes a
 * plain value only: some tools print a setting they can't use, so a secret bound to one would
 * land in the run's output (HAL-22020).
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
 * Whether the variable `name` is shaped like a key, as a bound secret's variable must be
 * (`action-catalog.agent-variable-check`): it ends in one of the key endings, such as `_TOKEN`, in
 * any case, and it is not on row C5's deny list.
 *
 * @example
 * isKeyShapedVariable("acme_deploy_token"); // true
 * isKeyShapedVariable("TZ"); // false
 * isKeyShapedVariable("PAPERCLIP_API_KEY"); // false
 */
export function isKeyShapedVariable(name: string): boolean {
  if (isDeniedVariable(name)) {
    return false;
  }
  const upper = name.toUpperCase();
  return allowedVariableEndings.some((ending) => upper.endsWith(ending));
}

/**
 * Whether a hire's or a join's variable `name` is allowed (`action-catalog.agent-variable-check`):
 * it is {@link isKeyShapedVariable key-shaped}, or it is one of the {@link plainAgentSettings}, in
 * any case, and it is not on row C5's deny list either. A deny list alone kept missing new kinds
 * of names (HAL-21995), so the deny list is the second check.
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
  return isKeyShapedVariable(name) || plainAgentSettings.some((setting) => upper === setting);
}
