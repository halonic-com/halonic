import { type CardStack, dropGoneCards, noCards, openCard } from "@halonicjs/studio-shell";
import type { AgentListing, AgentRef, AgentStep, AgentsHost } from "../api.ts";
import { type AgentTeamMember, handOffPath } from "../team.ts";
import { agentStepCardKey, agentStepOfCard } from "./agent-step-card.tsx";
import { pageWords } from "./page-words.ts";
import { subagentCardKey, subagentOfCard } from "./subagent-card.tsx";

/** The agent page's stack of cards, and the ways to change it. */
export interface AgentCards {
  readonly stack: CardStack;
  readonly set: (stack: CardStack) => void;
  readonly openSubagent: (agent: AgentListing) => void;
  readonly openAgentStep: (step: AgentStep) => void;
  readonly close: () => void;
}

/** The plain store behind {@link AgentCards}: no renderer, plain data and `subscribe`. */
export interface AgentCardsStore extends Omit<AgentCards, "stack"> {
  /** The stack now. */
  readonly getStack: () => CardStack;
  /** Calls `listener` each time the stack changes; returns the way to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Takes `item` as a subagent's card when it is in the page's team; says whether it did. */
  readonly takeTeamAgent: (item: { kind: string; hub?: string; id: string }) => boolean;
  /** Starts reading the team and watching the host; making the store does neither. */
  readonly start: () => void;
  /** Stops watching the host; `start` may follow again. */
  readonly stop: () => void;
}

/**
 * The cards stacked on the agent page's panel (flow-agents 7): a subagent and an agent step open
 * as cards, and a card whose agent or agent step is gone drops with every card above it, saying
 * so to screen readers through `announce`. The team is read at the start and each time the host
 * says the agents changed, so `takeTeamAgent` has its answer ready when the window asks. Making
 * the store has no side effects, so a renderer may make one and throw it away; `start` begins the
 * watching and `stop` ends it.
 */
export function createAgentCards(
  host: AgentsHost,
  { hubId, id }: AgentRef,
  announce: ((text: string) => void) | undefined,
): AgentCardsStore {
  let stack: CardStack = noCards;
  let team: readonly AgentTeamMember[] = [];
  let live = false;
  let unsubscribe: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const set = (next: CardStack) => {
    if (next === stack) return;
    stack = next;
    for (const listener of listeners) listener();
  };
  const openSubagent = (sub: AgentListing) =>
    set(openCard(stack, { key: subagentCardKey(sub), title: sub.name }));

  const readTeam = () =>
    host.team({ hubId, id }).then(
      (members) => {
        if (live) team = members;
      },
      // A team that can't be read takes nothing: the agent opens in its own tab instead.
      () => {
        if (live) team = [];
      },
    );
  const dropGone = async () => {
    if (stack.length === 0) return;
    const [members, agentSettings] = await Promise.all([
      host.team({ hubId, id }),
      host.settings({ hubId, id }),
    ]).catch(() => []);
    if (!live || members === undefined || agentSettings === undefined) return;
    const agents = new Set(members.map((member) => member.id));
    const steps = new Set(agentSettings.agentSteps.map((step) => step.id));
    const { stack: kept, removed } = dropGoneCards(stack, (card) => {
      const sub = subagentOfCard(card.key);
      const step = agentStepOfCard(card.key);
      return (sub === undefined || agents.has(sub)) && (step === undefined || steps.has(step));
    });
    if (removed === undefined) return;
    set(kept);
    announce?.(pageWords.cardRemoved(removed.title));
  };

  return {
    getStack: () => stack,
    set,
    openSubagent,
    openAgentStep: (step) => set(openCard(stack, { key: agentStepCardKey(step), title: step.id })),
    close: () => set(noCards),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    takeTeamAgent: (item) => {
      if (item.kind !== "agent" || item.hub !== hubId || item.id === id) return false;
      const member = team.find((each) => each.id === item.id);
      if (member === undefined || handOffPath(team, id, item.id) === undefined) return false;
      openSubagent(member);
      return true;
    },
    start: () => {
      if (live) return;
      live = true;
      void readTeam();
      unsubscribe = host.subscribe(() => {
        void readTeam();
        void dropGone();
      });
    },
    stop: () => {
      live = false;
      unsubscribe?.();
      unsubscribe = undefined;
    },
  };
}
