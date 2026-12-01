import type { ListRange } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import type { AgentsHost } from "../api.ts";
import { memoryAgentsHost } from "../memory-host.ts";
import { AgentLists } from "./agent-lists.ts";

function acmeHost(): AgentsHost {
  return memoryAgentsHost({
    hubs: [{ id: "support", name: "Support" }],
    agents: [
      { hubId: "support", id: "triage", name: "Triage", model: "fast" },
      { hubId: "support", id: "writer", name: "Writer", model: "fast" },
      { hubId: "support", id: "reviewer", name: "Reviewer", model: "fast" },
    ],
    modelAliases: ["fast"],
  });
}

/** The same host with no ranged read, so the list reads the whole list and slices it. */
function wholeListHost(host: AgentsHost): AgentsHost {
  const { listRange: _ranged, ...rest } = host;
  return rest;
}

verifies("agents.headless", () => {
  it("reads one range through the host's ranged read, without the whole list", async () => {
    const host = acmeHost();
    const ranged: AgentsHost = {
      ...host,
      list: () => Promise.reject(new Error("The whole list was read.")),
    };

    const page = await new AgentLists(ranged).agents({ from: "index", start: 1, count: 1 });

    expect(page.items.map((row) => row.agent.id)).toEqual(["writer"]);
    expect(page.items[0]?.id).toBe(JSON.stringify(["support", "writer"]));
    expect(page.total).toBe(3);
  });

  const writerId = JSON.stringify(["support", "writer"]);
  const ranges: readonly ListRange[] = [
    { from: "index", start: 0, count: 2 },
    { from: "index", start: 1, count: 1 },
    { from: "index", start: 0, count: 0 },
    { from: "index", start: 5, count: 2 },
    { from: "older", cursor: writerId, count: 5 },
    { from: "newer", cursor: writerId, count: 5 },
  ];

  it.each(ranges)("gives the same page with and without the ranged read: %o", async (range) => {
    const host = acmeHost();

    const ranged = await new AgentLists(host).agents(range);
    const sliced = await new AgentLists(wholeListHost(host)).agents(range);

    expect(ranged).toEqual(sliced);
  });

  it("rejects a cursor the list doesn't hold on both paths", async () => {
    const host = acmeHost();
    const range: ListRange = { from: "older", cursor: "gone", count: 1 };

    await expect(new AgentLists(host).agents(range)).rejects.toThrow("gone");
    await expect(new AgentLists(wholeListHost(host)).agents(range)).rejects.toThrow("gone");
  });
});
