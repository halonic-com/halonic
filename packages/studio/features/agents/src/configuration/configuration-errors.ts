import {
  type AgentSettings,
  type AgentToolList,
  type AgentToolOption,
  type AliasSummary,
  agentToolLists,
} from "../api.ts";
import { harnessModelCheck, modelCheck } from "./model-page.tsx";

/**
 * How many errors the agent's file has on each Configuration page that can have one: the Model
 * page's model the hub has no alias for or the agent's harness can't use, and the Tools page's
 * items the hub can't use.
 */
export interface ConfigurationErrors {
  readonly model: number;
  readonly tools: number;
}

/** No errors, also while what the count needs is still being read. */
export const noConfigurationErrors: ConfigurationErrors = { model: 0, tools: 0 };

/** The options each tool list offers, by list. */
export type ToolOptions = Readonly<Record<AgentToolList, readonly AgentToolOption[]>>;

/**
 * Counts the errors each page shows for what the agent's file says, by the pages' own checks. A
 * page whose list can't be read counts none, as the page then can't say an item is missing. The
 * Model page shows one error at most: the missing alias, or else the harness that can't use it,
 * as told by `summary`, the host's answer for the file's alias (`undefined` while it can't tell).
 *
 * @example
 * configurationErrors(settings, ["fast"], undefined); // { model: 1, tools: 0 } for model "smrt"
 */
export function configurationErrors(
  settings: AgentSettings,
  aliases: readonly string[] | undefined,
  toolOptions: ToolOptions | undefined,
  summary?: AliasSummary,
): ConfigurationErrors {
  const modelError =
    (aliases !== undefined && modelCheck(settings.model ?? "", aliases) !== null) ||
    harnessModelCheck(settings.harness, summary) !== null;
  const model = modelError ? 1 : 0;
  const tools =
    toolOptions === undefined
      ? 0
      : agentToolLists.reduce(
          (sum, list) =>
            sum +
            settings[list].filter((id) => !toolOptions[list].some((option) => option.id === id))
              .length,
          0,
        );
  return { model, tools };
}

/** The sum of the pages' errors, for the counter on the Configuration tab. */
export function errorTotal(errors: ConfigurationErrors): number {
  return errors.model + errors.tools;
}
