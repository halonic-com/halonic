import { useItemCardTaker } from "@halonicjs/studio-shell";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AgentRef, AgentsHost } from "../api.ts";
import { type AgentCards, createAgentCards } from "./agent-cards.ts";

export type { AgentCards } from "./agent-cards.ts";

/**
 * The agent page's cards (see {@link createAgentCards}), kept while the page stays mounted so they
 * stay across tab switches. An agent of its team that the window shows (`showItem`) opens as a
 * subagent's card while `showsCards` says the view the page shows draws the cards.
 */
export function useAgentCards(
  host: AgentsHost,
  agent: AgentRef,
  announce: ((text: string) => void) | undefined,
  showsCards: () => boolean = () => true,
): AgentCards {
  const latestAnnounce = useRef(announce);
  latestAnnounce.current = announce;
  const { hubId, id } = agent;
  // A fresh store per agent; the first one is made while drawing so the cards show at once.
  const [store, setStore] = useState(() =>
    createAgentCards(host, { hubId, id }, (text) => latestAnnounce.current?.(text)),
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return store.stop;
    }
    const started = createAgentCards(host, { hubId, id }, (text) => latestAnnounce.current?.(text));
    setStore(started);
    return started.stop;
    // `store` is left out on purpose: a new store is made only when the agent changes.
  }, [host, hubId, id]);
  const stack = useSyncExternalStore(store.subscribe, store.getStack);
  useItemCardTaker((item) => showsCards() && store.takeTeamAgent(item));
  return {
    stack,
    set: store.set,
    openSubagent: store.openSubagent,
    openAgentStep: store.openAgentStep,
    close: store.close,
  };
}
