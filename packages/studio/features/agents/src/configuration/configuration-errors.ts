import {
  type AgentSettings,
  type AgentToolList,
  type AgentToolOption,
  agentToolLists,
} from "../api.ts";
import { modelCheck } from "./model-page.tsx";

/**
 * How many errors the agent's file has on each Configuration page that can have one: the Model
 * page's model the hub has no alias for, and the Tools page's items the hub can't use.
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
 * page whose list can't be read counts none, as the page then can't say an item is missing.
 *
 * @example
 * configurationErrors(settings, ["fast"], undefined); // { model: 1, tools: 0 } for model "smrt"
 */
export function configurationErrors(
  settings: AgentSettings,
  aliases: readonly string[] | undefined,
  toolOptions: ToolOptions | undefined,
): ConfigurationErrors {
  const model = aliases !== undefined && modelCheck(settings.model ?? "", aliases) !== null ? 1 : 0;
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
