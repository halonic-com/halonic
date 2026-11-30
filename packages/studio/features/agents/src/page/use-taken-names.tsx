import { useEffect, useState } from "react";
import type { AgentRef, AgentsHost } from "../api.ts";
import { watchTakenNames } from "./taken-names.ts";

/** The names of the hub's other agents, for the rename check; see {@link watchTakenNames}. */
export function useTakenNames(host: AgentsHost, { hubId, id }: AgentRef): readonly string[] {
  const [takenNames, setTakenNames] = useState<readonly string[]>([]);
  useEffect(() => watchTakenNames(host, { hubId, id }, setTakenNames), [host, hubId, id]);
  return takenNames;
}
