import { useMemo } from "react";
import type { AgentRef, AgentSettings, AgentsHost } from "../api.ts";
import { type Load, useLoad } from "../page/use-load.tsx";
import {
  type ConfigurationErrors,
  configurationErrors,
  noConfigurationErrors,
  type ToolOptions,
} from "./configuration-errors.ts";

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
  if (read === undefined) return noConfigurationErrors;
  return configurationErrors(read, readValue(aliases), readValue(toolOptions.load));
}
