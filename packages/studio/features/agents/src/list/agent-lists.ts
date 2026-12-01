import {
  changesBetween,
  type ListChange,
  type ListPage,
  type ListRange,
  pageOf,
} from "@halonicjs/app";
import type { AgentListing, AgentsHost } from "../api.ts";

/**
 * An agent's row as a ranged read gives it, with a list id made of its hub and its id, since two
 * hubs can hold an agent with the same id.
 */
export interface ListedAgent {
  readonly id: string;
  readonly agent: AgentListing;
}

/**
 * The ranged read an {@link AgentsHost} may offer, so a range doesn't load the whole list. A range's
 * cursors and the page's `newer` and `older` are list ids, as {@link ListedAgent} gives them.
 */
export interface AgentsRangedHost {
  /**
   * One range of the workspace's agents, the same page `pageOf` gives for `list()`: same order,
   * total and edges. Rejects with the reason it couldn't read them, or with `ListCursorError`
   * when the range's cursor is not in the list.
   */
  listRange?(range: ListRange): Promise<ListPage<AgentListing>>;
}

/**
 * The Agents list read a range at a time, in the host's order, for a renderer that shows "rows
 * 200–260" or "the rows after this one" rather than the whole list, and its changes as ids and
 * changed rows rather than the whole list again.
 *
 * @example
 * const lists = new AgentLists(host);
 * const page = await lists.agents({ from: "index", start: 0, count: 50 });
 * const stop = lists.watchAgents((change) => apply(change));
 */
export class AgentLists {
  private readonly host: AgentsHost;

  constructor(host: AgentsHost) {
    this.host = host;
  }

  /** One range of the workspace's agents. Rejects with the reason the host couldn't list them. */
  async agents(range: ListRange): Promise<ListPage<ListedAgent>> {
    if (this.host.listRange === undefined) {
      return pageOf(listed(await this.host.list()), range);
    }
    const page = await this.host.listRange(range);
    return { ...page, items: listed(page.items) };
  }

  /**
   * Calls `listener` with how the list changed, by id, each time the host says it may have
   * changed, until the returned function is called. Reads land in order; a failed read is logged
   * and the next change reads again.
   */
  watchAgents(listener: (change: ListChange<ListedAgent>) => void): () => void {
    let shown: readonly ListedAgent[] = [];
    let stopped = false;
    let reading = Promise.resolve();
    const readAgain = () => {
      reading = reading.then(async () => {
        try {
          const agents = listed(await this.host.list());
          if (stopped) return;
          const change = changesBetween("agents.list", shown, agents);
          shown = agents;
          if (change.added.length + change.updated.length + change.removed.length > 0) {
            listener(change);
          }
        } catch (error: unknown) {
          console.error("The Agents list couldn't read the agents again:", error);
        }
      });
    };
    readAgain();
    const stopWatching = this.host.subscribe(readAgain);
    return () => {
      stopped = true;
      stopWatching();
    };
  }
}

function listed(agents: readonly AgentListing[]): ListedAgent[] {
  return agents.map((agent) => ({ id: JSON.stringify([agent.hubId, agent.id]), agent }));
}

/**
 * One range of `agents`, with list ids as its cursors, for a host that keeps its agents in hand.
 *
 * @throws ListCursorError when the range's cursor is not in the list
 */
export function agentsRangeOf(
  agents: readonly AgentListing[],
  range: ListRange,
): ListPage<AgentListing> {
  const page = pageOf(listed(agents), range);
  return { ...page, items: page.items.map((row) => row.agent) };
}
