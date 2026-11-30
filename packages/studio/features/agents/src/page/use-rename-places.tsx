import { useEffect, useState } from "react";
import type { AgentRef, AgentsHost } from "../api.ts";
import { renamePlaces } from "./rename-places.ts";

/**
 * The places a rename of the agent also updates, for the line under its name field; read again
 * when a file changes. The line is a help, so when the workflows or routines can't be read it
 * names none, and the rename still works.
 */
export function useRenamePlaces(host: AgentsHost, { hubId, id }: AgentRef): readonly string[] {
  const [places, setPlaces] = useState<readonly string[]>([]);
  useEffect(() => {
    let stopped = false;
    const read = () =>
      Promise.all([host.referencesTo({ hubId, id }), host.routinesOf?.({ hubId, id }) ?? []])
        .then(([users, routines]) => renamePlaces(users, routines))
        .catch(() => [])
        .then((next) => {
          if (!stopped) setPlaces(next);
        });
    void read();
    const unsubscribe = host.subscribe(() => void read());
    return () => {
      stopped = true;
      unsubscribe();
    };
  }, [host, hubId, id]);
  return places;
}
