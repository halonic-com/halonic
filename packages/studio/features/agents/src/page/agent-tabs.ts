import type { Tab } from "@halonicjs/studio-kit";
import { configurationWords } from "../configuration/configuration-words.ts";
import { mapWords } from "../map/map-words.ts";
import { pageWords } from "./page-words.ts";

/** The views of the agent page's panel. */
export type AgentView = "flow" | "configuration" | "runs";

/**
 * The panel's views. Configuration carries the number of errors on its pages, read as
 * "Configuration, 2 errors" (`agents.configuration.error-counts`).
 */
export function agentTabs(errors: number): readonly [Tab<AgentView>, ...Tab<AgentView>[]] {
  return [
    { id: "flow", label: mapWords.tab },
    {
      id: "configuration",
      label: configurationWords.tab,
      ...(errors > 0 && {
        count: { value: errors, tone: "danger" as const, name: configurationWords.errors(errors) },
      }),
    },
    { id: "runs", label: pageWords.runsHeading },
  ];
}
