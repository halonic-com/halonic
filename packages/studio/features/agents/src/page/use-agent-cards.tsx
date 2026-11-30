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
  // A fresh store per agent. Making one has no side effects, so it is made while drawing (the
  // cards show at once) and the effect starts and stops it.
  const [current, setCurrent] = useState(() => ({
    host,
    hubId,
    id,
    store: createAgentCards(host, { hubId, id }, (text) => latestAnnounce.current?.(text)),
  }));
  let store = current.store;
  if (current.host !== host || current.hubId !== hubId || current.id !== id) {
    store = createAgentCards(host, { hubId, id }, (text) => latestAnnounce.current?.(text));
    setCurrent({ host, hubId, id, store });
  }
  useEffect(() => {
    store.start();
    return store.stop;
  }, [store]);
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
