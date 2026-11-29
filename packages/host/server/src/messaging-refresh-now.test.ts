import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { Server } from "./api.ts";
import { callMessaging, errorCode } from "./messaging-client.test-helper.ts";
import { polledServer } from "./messaging-poll-loop.test-helper.ts";

/**
 * The provider behind the loop: a fake with one source, whose `refresh` counts the polls, calls
 * `started`, then waits for `held` while a test sets it.
 */
function heldProvider() {
  const fake = new FakeAgentMessaging();
  const source = fake.addSource({ label: "Paperclip · Acme" });
  const state = { polls: 0, held: undefined as Promise<void> | undefined, started: () => {} };
  const provider = {
    fake,
    refresh: async () => {
      state.polls += 1;
      state.started();
      await state.held;
    },
  };
  return { provider, source, state };
}

/** Resolves when the provider's next `refresh` starts. */
function nextRefresh(state: ReturnType<typeof heldProvider>["state"]): Promise<void> {
  return new Promise((resolve) => {
    state.started = resolve;
  });
}

/** A gate a test opens when it chooses; until then, whatever waits on it waits. */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

/** One desktop's `POST /api/messaging/refresh-now`, as its status. */
async function refreshNow(server: Server, headers: Record<string, string>): Promise<number> {
  return (await callMessaging(server, "POST", "refresh-now", { headers, body: {} })).status;
}

/** The first session `polledServer` signed in. */
async function oneDesktop(provider: ReturnType<typeof heldProvider>["provider"]) {
  const started = await polledServer(provider, 1);
  const [desktop] = started.sessions;
  if (desktop === undefined) throw new Error("no desktop");
  return { ...started, desktop };
}

verifies("server.messaging-routes", () => {
  describe("refresh-now", () => {
    it("reads the sources again after the call, and a list read meanwhile waits for that read", async () => {
      const { provider, source, state } = heldProvider();
      const { server, desktop } = await oneDesktop(provider);
      expect(await desktop.messaging.listInboxItems()).toEqual([]);
      provider.fake.addInboxItem(source.id, { question: "Hire Iris?" });
      const held = gate();
      state.held = held.opened;
      const started = nextRefresh(state);

      const refreshed = refreshNow(server, desktop.headers);
      await started;
      const listed = desktop.messaging.listInboxItems();
      held.open();

      expect(await refreshed).toBe(204);
      expect((await listed).map((item) => item.question)).toEqual(["Hire Iris?"]);
      expect(state.polls).toBe(2);
    });

    it("answers 502 when the read fails, and keeps nothing, so the next read polls again", async () => {
      const { provider, source, state } = heldProvider();
      const { server, desktop } = await oneDesktop(provider);
      provider.fake.addInboxItem(source.id, { question: "Hire Iris?" });
      const working = provider.refresh;
      provider.refresh = async () => {
        provider.refresh = working;
        state.polls += 1;
        throw new Error("Paperclip is down");
      };
      const listInboxItems = provider.fake.listInboxItems.bind(provider.fake);

      const refreshFailed = await callMessaging(server, "POST", "refresh-now", {
        headers: desktop.headers,
        body: {},
      });
      provider.fake.listInboxItems = async () => {
        provider.fake.listInboxItems = listInboxItems;
        throw new Error("Paperclip refused the approvals list");
      };
      const inboxFailed = await refreshNow(server, desktop.headers);
      const listed = await desktop.messaging.listInboxItems();

      expect(refreshFailed.status).toBe(502);
      expect(await errorCode(refreshFailed)).toBe("messaging_failed");
      expect(inboxFailed).toBe(502);
      expect(listed.map((item) => item.question)).toEqual(["Hire Iris?"]);
      expect(state.polls).toBe(4);
    });

    it("shares one read among the calls made while one runs, and starts it after that one", async () => {
      const { provider, source, state } = heldProvider();
      const { loop, desktop } = await oneDesktop(provider);
      const first = gate();
      state.held = first.opened;
      const started = nextRefresh(state);
      const running = loop.refreshNow();
      await started;
      provider.fake.addInboxItem(source.id, { question: "Hire Iris?" });
      const second = gate();

      const waiting = [loop.refreshNow(), loop.refreshNow()];
      expect(state.polls).toBe(2);
      state.held = second.opened;
      first.open();
      await running;
      second.open();
      await Promise.all(waiting);

      expect(state.polls).toBe(3);
      const listed = await desktop.messaging.listInboxItems();
      expect(listed.map((item) => item.question)).toEqual(["Hire Iris?"]);
      expect(state.polls).toBe(3);
    });
  });
});
