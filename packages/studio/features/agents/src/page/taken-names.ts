import type { AgentRef, AgentsHost } from "../api.ts";

/**
 * Hands `show` the names of the hub's other agents, for the rename check, and again after each
 * change of a file, until the returned function is called. A failed read shows no names.
 */
export function watchTakenNames(
  host: AgentsHost,
  { hubId, id }: AgentRef,
  show: (names: readonly string[]) => void,
): () => void {
  const read = () =>
    host
      .list()
      .then((agents) =>
        show(
          agents
            .filter((agent) => agent.hubId === hubId && agent.id !== id)
            .map((agent) => agent.name),
        ),
      )
      .catch(() => show([]));
  void read();
  return host.subscribe(() => void read());
}
