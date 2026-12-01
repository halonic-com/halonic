import type { CommandSpec, ListChange, ListPage, ListRange } from "@halonicjs/app";
import { fakeService, HeadlessApp } from "@halonicjs/testing-headless-app";
import {
  type AgentChange,
  AgentListsService,
  type AgentRef,
  type AgentSettings,
  type AgentsHost,
  AgentsHostService,
  type ListedAgent,
} from "../api.ts";
import { agentsFeature } from "../feature.ts";
import { memoryAgentsHost } from "../memory-host.ts";

type AgentsCommands = {
  "agents.list": CommandSpec<ListRange, ListPage<ListedAgent>>;
  "agents.open": CommandSpec<AgentRef, AgentSettings>;
  "agents.change": CommandSpec<{ agent: AgentRef; change: AgentChange }, AgentSettings>;
};
type AgentsEvents = { "agents.list-changed": ListChange<ListedAgent> };

/** The Agents feature booted headless on an in-memory host, with a way to stop. */
export interface BootedAgents {
  readonly app: HeadlessApp<AgentsCommands, AgentsEvents>;
  readonly host: AgentsHost;
  /** Stops hearing changes and closes the app. */
  stop(): Promise<void>;
}

/**
 * Boots the Agents feature with no screens on an in-memory host with Acme's Support hub and three
 * agents. Until the app registers a feature's commands from `feature.ts`, this bridges the
 * feature's services to the app's command and event buses itself.
 */
export function bootAgents(): BootedAgents {
  const host = memoryAgentsHost({
    hubs: [{ id: "support", name: "Support" }],
    agents: [
      { hubId: "support", id: "triage", name: "Triage", model: "fast" },
      { hubId: "support", id: "writer", name: "Writer", model: "fast" },
      { hubId: "support", id: "reviewer", name: "Reviewer", model: "fast" },
    ],
    modelAliases: ["fast", "careful"],
  });
  const app = HeadlessApp.boot<AgentsCommands, AgentsEvents>({
    features: [agentsFeature],
    fakes: [fakeService(AgentsHostService, host)],
  });
  const lists = app.service(AgentListsService);
  const agents = app.service(AgentsHostService);
  app.commands.register("agents.list", (range) => lists.agents(range));
  app.commands.register("agents.open", (agent) => agents.settings(agent));
  app.commands.register("agents.change", async ({ agent, change }) => {
    await agents.update(agent, change);
    return agents.settings(agent);
  });
  const stopWatching = lists.watchAgents((change) =>
    app.events.emit("agents.list-changed", change),
  );
  return {
    app,
    host,
    stop: () => {
      stopWatching();
      return app.close();
    },
  };
}

/**
 * Reads one range of the Agents list, opens an agent and changes its model on a booted Agents
 * feature. The headless test runs it in a fresh Node to list the modules it loads.
 */
export async function run(): Promise<void> {
  const { app, stop } = bootAgents();
  try {
    await app.send("agents.list", { from: "index", start: 1, count: 1 });
    const writer = { hubId: "support", id: "writer" };
    await app.send("agents.open", writer);
    await app.send("agents.change", { agent: writer, change: { model: "careful" } });
  } finally {
    await stop();
  }
}
