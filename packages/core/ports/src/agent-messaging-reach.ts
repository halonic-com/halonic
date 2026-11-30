// What approving a risky inbox item gives an agent, by name only (requirement
// `ports.agent-messaging-reach`). Studio's desktop shell builds its own confirmation
// from it, so the person sees what an approve reaches before anything is sent.
import type { InboxItem } from "./agent-messaging.ts";

/** The most environment variables one item's {@link InboxReach} names. */
export const inboxReachEnvMax = 100;

/** The longest name an {@link InboxReach} holds, in characters. */
export const inboxReachNameMax = 200;

/** One environment variable an approve would set for an agent: its name, never its value. */
export interface InboxReachEnv {
  /** The variable's name, such as `ACME_DEPLOY_TOKEN`. */
  name: string;
  /** Whether it binds a secret kept by the source rather than a plain value. */
  bindsSecret: boolean;
  /**
   * Set when the source refuses the variable, such as a name on row C5's deny list, a secret
   * bound to a name that isn't key-shaped or a plain value under one that is: the approve is
   * refused.
   */
  denied?: true;
}

/** The secret an approve would create or give an agent: its name and setting path, never its value. */
export interface InboxReachSecret {
  /** The secret's name in the source, such as "Acme deploy token". */
  name: string;
  /** Where the agent would read it, such as `env.ACME_DEPLOY_TOKEN`. */
  settingPath?: string;
  /**
   * Set when the source refuses the setting path's variable, such as one that isn't key-shaped
   * or is on row C5's deny list: the approve is refused.
   */
  denied?: true;
}

/**
 * What approving or accepting a `risky` item reaches, set by the provider only and only from the
 * source's own record, never from the question an agent wrote. It holds names only, never a value:
 * no secret, no environment variable's value and no setting's value.
 */
export interface InboxReach {
  /** The agent the approve acts for: the one hired, joining or getting the secret. */
  agent?: string;
  secret?: InboxReachSecret;
  /** The adapter the agent would run with, such as `process`. */
  adapter?: string;
  /** The environment variables the agent would get, by name. */
  env?: readonly InboxReachEnv[];
  /**
   * How many more variables the agent would get than `env` names: those past the limit, or with
   * a name a confirmation can't show. Apps say they exist, so an approve never hides one.
   */
  envLeftOut?: number;
  /** Set when the source's variables can't be read as names with values: the approve is refused. */
  envUnreadable?: true;
}

/**
 * Whether approving an item with `reach` would set a variable the source refuses, such as one on
 * row C5's deny list, or variables the source couldn't tell by name (`ports.agent-messaging-reach-denied`). The app refuses such an
 * approve before it asks the person, as the stepper refuses the name.
 */
export function reachIsDenied(reach: InboxReach | undefined): boolean {
  if (reach === undefined) return false;
  return (
    reach.envUnreadable === true ||
    reach.secret?.denied === true ||
    (reach.env ?? []).some((each) => each.denied === true)
  );
}

/**
 * Whether an item's `reach` holds together: only a `risky` item has one, and each name in it is
 * 1 to {@link inboxReachNameMax} characters with no control, format or lone surrogate character,
 * so a confirmation can show it on one line as it is, with at most {@link inboxReachEnvMax}
 * variables, each named once, any `envLeftOut` a whole number above 0, and each `denied` and
 * `envUnreadable`, when set, `true`. An option's
 * `declines`, when set, is `true`.
 *
 * @example
 * inboxReachFits({ ...item, risk: "normal", reach: { agent: "Ada" } }); // false
 */
export function inboxReachFits(item: InboxItem): boolean {
  if (!item.options.every((option) => option.declines === undefined || option.declines === true)) {
    return false;
  }
  const reach = item.reach;
  if (reach === undefined) return true;
  if (item.risk !== "risky") return false;
  const env = reach.env ?? [];
  const envNames = env.map((each) => each.name);
  if (env.length > inboxReachEnvMax || new Set(envNames).size !== envNames.length) return false;
  const flags = [reach.envUnreadable, reach.secret?.denied, ...env.map((each) => each.denied)];
  if (!flags.every((flag) => flag === undefined || flag === true)) return false;
  const leftOut = reach.envLeftOut;
  if (leftOut !== undefined && !(Number.isInteger(leftOut) && leftOut > 0)) return false;
  const names = [reach.agent, reach.adapter, reach.secret?.name, reach.secret?.settingPath];
  return [...names, ...envNames].every((name) => name === undefined || reachNameFits(name));
}

// Control characters break a line; format characters (Cf), such as U+202E and U+200B, can reorder
// or hide parts of it next to the app's own words in a native dialog. A lone surrogate (Cs) isn't
// text at all, and JSON readers such as serde_json refuse it.
const controlOrFormatCharacter = /[\p{Cc}\p{Cf}\p{Cs}]/u;

/** Whether `name` fits a reach: not blank, short enough, and shown on one line as it is. */
export function reachNameFits(name: string): boolean {
  return (
    name.trim() !== "" && name.length <= inboxReachNameMax && !controlOrFormatCharacter.test(name)
  );
}
