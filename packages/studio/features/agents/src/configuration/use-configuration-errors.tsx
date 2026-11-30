import { useMemo } from "react";
import type { AgentRef, AgentSettings, AgentsHost } from "../api.ts";
import { type Load, useLoad } from "../page/use-load.tsx";
import {
  type ConfigurationErrors,
  configurationErrors,
  noConfigurationErrors,
  type ToolOptions,
} from "./configuration-errors.ts";
import { useAliasSummary } from "./use-alias-summary.tsx";

/** The value of a load once it is read; `undefined` while it is read or when it failed. */
const readValue = <Value,>(load: Load<Value>): Value | undefined =>
  load.kind === "ready" ? load.value : undefined;

/**
 * The agent's Configuration errors (`agents.configuration.error-counts`), read again when a file
 * changes, so the counters show before the person opens the page that has them.
 */
export function useConfigurationErrors(
  host: AgentsHost,
  { hubId, id }: AgentRef,
  settings: Load<AgentSettings>,
  aliases: Load<readonly string[]>,
): ConfigurationErrors {
  const toolsSource = useMemo(
    () => ({
      fetch: () => host.toolOptions({ hubId, id }),
      subscribe: (onChange: () => void) => host.subscribe(onChange),
    }),
    [host, hubId, id],
  );
  const toolOptions = useLoad<ToolOptions>(toolsSource);
  const read = readValue(settings);
  const hubAliases = readValue(aliases);
  // As on the Model page, only an alias of the hub is asked about the harness.
  const model = read?.model ?? "";
  const summary = useAliasSummary(
    host,
    { hubId, id },
    hubAliases?.includes(model) === true ? model : "",
  );
  if (read === undefined) return noConfigurationErrors;
  return configurationErrors(read, hubAliases, readValue(toolOptions.load), summary);
}
