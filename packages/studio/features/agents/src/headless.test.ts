import type { ListChange } from "@halonicjs/app";
import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import type { ListedAgent } from "./api.ts";
import { TryItSession } from "./chat/try-it-session.ts";
import { memoryAgentsHost } from "./memory-host.ts";
import { type BootedAgents, bootAgents } from "./test-support/headless-agents.spec.ts";

const scenario = new URL("./test-support/headless-agents.spec.ts", import.meta.url);
const writer = { hubId: "support", id: "writer" };

let booted: BootedAgents | undefined;

afterEach(async () => {
  await booted?.stop();
  booted = undefined;
});

/** The Agents feature booted headless, stopped after each test. */
function boot(): BootedAgents {
  booted = bootAgents();
  return booted;
}

/** The next change of the list the app emits. */
function nextChange({ app }: BootedAgents): Promise<ListChange<ListedAgent>> {
  return new Promise((resolve) => {
    const stop = app.events.on("agents.list-changed", (change) => {
      stop();
      resolve(change);
    });
  });
}

verifies("agents.headless", () => {
  it("reads one range of the list, in the host's order", async () => {
    const { app } = boot();

    const page = await app.send("agents.list", { from: "index", start: 1, count: 1 });

    expect(page.items.map((row) => row.agent.name)).toEqual(["Writer"]);
    expect(page.items[0]?.id).toBe(JSON.stringify(["support", "writer"]));
    expect(page).toMatchObject({ start: 1, total: 3 });
  });

  it("opens an agent and changes its model through the app's commands", async () => {
    const { app } = boot();

    expect(await app.send("agents.open", writer)).toMatchObject({ model: "fast" });
    const changed = await app.send("agents.change", {
      agent: writer,
      change: { model: "careful" },
    });

    expect(changed).toMatchObject({ model: "careful" });
  });

  it("tells how the list changed by id, not the whole list again", async () => {
    const agents = boot();
    // The first read lists every agent as added; the change after it is the one under test.
    await nextChange(agents);
    const changed = nextChange(agents);

    await agents.app.send("agents.change", { agent: writer, change: { name: "Copywriter" } });

    const change = await changed;
    expect(change.updated.map((row) => row.agent.name)).toEqual(["Copywriter"]);
    expect(change.added).toEqual([]);
    expect(change.removed).toEqual([]);
    expect(change.total).toBe(3);
  });

  it("draws a Try it reply's streamed text on the frames it is given", async () => {
    const frames: (() => void)[] = [];
    const host = memoryAgentsHost({
      hubs: [{ id: "support", name: "Support" }],
      agents: [{ hubId: "support", id: "writer", name: "Writer" }],
      // The reply streams "Do" and never ends, so only the frame draws it.
      answer: (_agent, request) => {
        request.listener?.onText?.({ kind: "delta", text: "Do" });
        return new Promise(() => undefined);
      },
    });
    const session = new TryItSession({
      host,
      agent: writer,
      said: () => ({ name: "Writer", announce: () => undefined }),
      toasts: () => null,
      frames: { request: (callback) => frames.push(callback), cancel: () => undefined },
    });
    session.start();
    const writing = () => session.getState().transcript.turns[0]?.writing;

    session.send("Hello");
    await vi.waitFor(() => expect(frames).toHaveLength(1));
    expect(writing()).toBeUndefined();

    frames[0]?.();
    expect(writing()).toBe("Do");
    session.close();
  });

  it("boots and runs in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(scenario);

    expect(loaded.some((url) => url.includes("/features/agents/src/feature.ts"))).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});
