import { isAllowedAgentVariable, isKeyShapedVariable } from "@halonicjs/action-catalog";
import {
  type InboxReach,
  type InboxReachEnv,
  inboxReachEnvMax,
  inboxReachNameMax,
  reachNameFits,
} from "@halonicjs/ports";
import { asRecord, field, type JsonRecord, text } from "./json.ts";

// What approving a risky item reaches, by name (`paperclip-client.risky-reach`), for the desktop
// shell's own confirmation. Each function reads only the fields it names. Of an environment
// binding it reads only `type`, never `value` or `secretId`, so no value can reach an item.

/**
 * `value` as a name a confirmation shows on one line: format characters and lone surrogates are
 * dropped, control characters and runs of white space become one space, and a name longer than
 * the port takes is cut between code points, ending in "…", so no surrogate pair is split.
 */
function shown(value: string | undefined): string | undefined {
  const line = value
    ?.replace(/[\p{Cf}\p{Cs}]/gu, "")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
  if (line === undefined || line === "") {
    return undefined;
  }
  if (line.length <= inboxReachNameMax) {
    return line;
  }
  let cut = "";
  for (const codePoint of line) {
    if (cut.length + codePoint.length > inboxReachNameMax - 1) break;
    cut += codePoint;
  }
  return `${cut}…`;
}

/**
 * Whether a binding counts as binding a secret. A plain binding is `type: "plain"` or a legacy
 * bare string: only `type` is read. Any other shape, such as a binding type Paperclip adds later,
 * counts as binding a secret.
 */
function bindsSecret(binding: unknown): boolean {
  return typeof binding !== "string" && text(asRecord(binding), "type") !== "plain";
}

/**
 * Whether a hire's or a join's variable `name` is refused (`paperclip-client.risky-reach-denied`):
 * a key binds a secret, and a setting holds a plain value. So a secret bound to a name that isn't
 * key-shaped is refused, and so is a plain value under a key-shaped name or a name that isn't
 * allowed at all (`action-catalog.agent-variable-check`), row C5's deny list included.
 */
function refusedVariable(name: string, secret: boolean): boolean {
  if (secret) {
    return !isKeyShapedVariable(name);
  }
  return !isAllowedAgentVariable(name) || isKeyShapedVariable(name);
}

/**
 * The variables of an `env` setting by name, with which bind a secret and which are refused
 * ({@link refusedVariable}), and how many it left out: those past the port's limit and those
 * whose name can't be shown as it is. Refused names come first, so the limit never hides one. An
 * `env` that isn't a set of names, or a refused name left out all the same, is `envUnreadable`,
 * so the approve fails closed (`paperclip-client.risky-reach-denied`).
 */
function envReach(env: unknown): Pick<InboxReach, "env" | "envLeftOut" | "envUnreadable"> {
  if (env === undefined) {
    return {};
  }
  const bindings = asRecord(env);
  if (bindings === undefined) {
    return { envUnreadable: true };
  }
  const variables = Object.keys(bindings).map((name) => {
    const secret = bindsSecret(field(bindings, name));
    return { name, bindsSecret: secret, refused: refusedVariable(name, secret) };
  });
  const shownVariables = variables.filter((each) => reachNameFits(each.name));
  const named: InboxReachEnv[] = [
    ...shownVariables.filter((each) => each.refused),
    ...shownVariables.filter((each) => !each.refused),
  ]
    .slice(0, inboxReachEnvMax)
    .map(({ name, bindsSecret: secret, refused }) => ({
      name,
      bindsSecret: secret,
      ...(refused ? { denied: true } : {}),
    }));
  const leftOut = variables.length - named.length;
  const deniedNamed = named.filter((each) => each.denied === true).length;
  const deniedLeftOut = variables.filter((each) => each.refused).length > deniedNamed;
  return {
    ...(named.length === 0 ? {} : { env: named }),
    ...(leftOut === 0 ? {} : { envLeftOut: leftOut }),
    ...(deniedLeftOut ? { envUnreadable: true } : {}),
  };
}

/** A reach whose parts may each be left undefined. */
type ReachParts = { [Part in keyof InboxReach]?: InboxReach[Part] | undefined };

/** `parts` without the ones left undefined, or `undefined` when nothing is left. */
function reachOf(parts: ReachParts): InboxReach | undefined {
  const reach = Object.fromEntries(
    Object.entries(parts).filter(([, value]) => value !== undefined),
  ) as InboxReach;
  return Object.keys(reach).length === 0 ? undefined : reach;
}

/** A setting path that names one variable: exactly `env.` and the variable's name. */
const envSettingPath = /^env\.([A-Za-z_][A-Za-z0-9_]*)$/;

/**
 * The secret a binding gives an agent, with its setting path, marked `denied` unless the path's
 * variable, such as `ACME_REGION` in `env.ACME_REGION`, is key-shaped: a bound secret is always a
 * key, so the plain settings don't apply, and row C5's deny list is checked too. The check reads
 * the path as Paperclip sent it, not as it is shown. A path that is missing or isn't exactly
 * `env.<NAME>` (`env[NODE_OPTIONS]`, `adapterConfig.env.NODE_OPTIONS`) can't be checked, so its
 * secret is `denied` too, and a denied path without a secret's name to show it under can't be
 * shown: either is `envUnreadable`, so the approve still fails closed
 * (`paperclip-client.risky-reach-unreadable`).
 */
function boundSecret(
  name: string | undefined,
  configPath: string | undefined,
): Pick<ReachParts, "secret" | "envUnreadable"> {
  const variable = configPath === undefined ? undefined : envSettingPath.exec(configPath)?.[1];
  const unreadable = variable === undefined;
  const denied = variable === undefined || !isKeyShapedVariable(variable);
  if (name === undefined) {
    return denied ? { envUnreadable: true } : {};
  }
  const settingPath = shown(configPath);
  return {
    secret: {
      name,
      ...(settingPath === undefined ? {} : { settingPath }),
      ...(denied ? { denied: true } : {}),
    },
    ...(unreadable ? { envUnreadable: true } : {}),
  };
}

/**
 * The variables of a hire's `adapterConfig` or a join's `agentDefaultsPayload`. Settings that are
 * present but not an object (a string, a list, a hire's `null`) are `envUnreadable`, so the
 * approve fails closed (`paperclip-client.risky-reach-unreadable`).
 */
function settingsReach(
  settings: unknown,
): Pick<InboxReach, "env" | "envLeftOut" | "envUnreadable"> {
  if (settings === undefined) {
    return {};
  }
  const record = asRecord(settings);
  if (record === undefined) {
    return { envUnreadable: true };
  }
  return envReach(field(record, "env"));
}

/** What approving a `hire_agent` approval reaches: the agent hired, its adapter and its variables. */
export function hireReach(payload: JsonRecord | undefined): InboxReach | undefined {
  return reachOf({
    agent: shown(text(payload, "name")),
    adapter: shown(text(payload, "adapterType")),
    ...settingsReach(field(payload, "adapterConfig")),
  });
}

/**
 * What approving an agent's join request reaches: the agent, its adapter and the variables of its
 * adapter defaults. A person's join request reaches no agent, so it has none.
 */
export function joinReach(record: JsonRecord): InboxReach | undefined {
  if (text(record, "requestType") !== "agent") {
    return undefined;
  }
  // Paperclip sends `agentDefaultsPayload: null` for a join that brought no defaults, so `null`
  // sets no variables, like a missing field (HAL-22371).
  const defaults = field(record, "agentDefaultsPayload");
  return reachOf({
    agent: shown(text(record, "agentName")),
    adapter: shown(text(record, "adapterType")),
    ...settingsReach(defaults === null ? undefined : defaults),
  });
}

/**
 * What approving a secret proposal reaches: for a binding, the agent that gets the secret and its
 * setting path; for a new secret, the agent that proposed it and the secret's name.
 */
export function proposalReach(
  record: JsonRecord,
  proposer: string | undefined,
): InboxReach | undefined {
  if (text(record, "kind") === "binding") {
    const name = shown(text(record, "secretName") ?? text(record, "secretProposalName"));
    return reachOf({
      agent: shown(text(asRecord(field(record, "target")), "name")),
      ...boundSecret(name, text(record, "configPath")),
    });
  }
  const name = shown(text(record, "proposedName") ?? text(record, "proposedKey"));
  return reachOf({ agent: shown(proposer), secret: name === undefined ? undefined : { name } });
}

/** A confirmation card's `payload.secretProposal`, which Paperclip sets when accepting the card approves a secret binding. */
function cardProposal(payload: JsonRecord | undefined): JsonRecord | undefined {
  return asRecord(field(payload, "secretProposal"));
}

/**
 * Whether accepting a card approves a secret proposal: Paperclip set `payload.secretProposal` on
 * it, and its Accept approves the binding, so it is as risky as the proposal itself.
 */
export function cardApprovesProposal(payload: JsonRecord | undefined): boolean {
  return cardProposal(payload) !== undefined;
}

/**
 * What accepting a card that carries a secret proposal reaches: the agent that gets the secret
 * (`targetAgentName`) and the secret (`sourceSecretLabel`) with its setting path (`configPath`).
 */
export function cardReach(payload: JsonRecord | undefined): InboxReach | undefined {
  const proposal = cardProposal(payload);
  if (proposal === undefined) {
    return undefined;
  }
  const name = shown(text(proposal, "sourceSecretLabel"));
  return reachOf({
    agent: shown(text(proposal, "targetAgentName")),
    ...boundSecret(name, text(proposal, "configPath")),
  });
}
