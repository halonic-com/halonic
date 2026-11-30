import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentMessaging, MessagingId } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CachedAgentMessaging } from "./cached-agent-messaging.ts";

/**
 * Two sources joined as the messaging hub joins two providers: while a source's read fails, its
 * items are left out of the answer and the other source's items still come back. The failing
 * source stays online, as a Paperclip source does on a 5xx or 429 (HAL-19683).
 */
function joinedProviders(fake: FakeAgentMessaging, failing: Set<MessagingId>): AgentMessaging {
  const answered =
    <Item extends { source: MessagingId }>(list: () => Promise<readonly Item[]>) =>
    async () =>
      (await list()).filter((item) => !failing.has(item.source));
  const lists: Partial<AgentMessaging> = {
    listAgents: answered(() => fake.listAgents()),
    listConversations: answered(() => fake.listConversations()),
    listInboxItems: answered(() => fake.listInboxItems()),
    listWork: answered(() => fake.listWork()),
  };
  return new Proxy(fake, {
    get: (target, key, receiver) => Reflect.get(lists, key) ?? Reflect.get(target, key, receiver),
  });
}

verifies("agent-host.agent-messaging-cache", () => {
  describe("CachedAgentMessaging after a source's read fails", () => {
    let folder: string;
    let fake: FakeAgentMessaging;
    let failing: Set<MessagingId>;
    let messaging: CachedAgentMessaging;

    beforeEach(async () => {
      folder = await mkdtemp(join(tmpdir(), "halonic-messaging-cache-"));
      fake = new FakeAgentMessaging({ now: () => new Date("2026-11-24T14:02:00.000Z") });
      failing = new Set();
      messaging = new CachedAgentMessaging(joinedProviders(fake, failing), {
        folder: join(folder, "messaging-cache"),
        workspaceRoots: [join(folder, "acme-workspace")],
        warn: (message) => {
          throw new Error(`unexpected cache warning: ${message}`);
        },
      });
    });

    afterEach(async () => {
      await rm(folder, { recursive: true, force: true });
    });

    /** A source with an agent, a chat and an open card. */
    function addSource(label: string) {
      const source = fake.addSource({ label });
      const lead = fake.addAgent(source.id, { name: "Chief", title: "CEO" });
      fake.addConversation(lead.id);
      fake.addInboxItem(source.id, { question: `Ship ${label}'s launch plan?` });
      return source;
    }

    async function readAll() {
      return {
        agents: await messaging.listAgents(),
        conversations: await messaging.listConversations(),
        inbox: await messaging.listInboxItems(),
      };
    }

    it("keeps a source's cached chats and cards when its read fails once and it then goes offline", async () => {
      addSource("Acme");
      const globex = addSource("Globex");
      const live = await readAll();

      failing.add(globex.id);
      const failed = await readAll();
      expect(failed.conversations.some((each) => each.source === globex.id)).toBe(false);
      failing.delete(globex.id);
      fake.goOffline(globex.id);

      expect(await readAll()).toEqual(live);
      expect(live.conversations.filter((each) => each.source === globex.id)).toHaveLength(1);
      expect(live.inbox.filter((each) => each.source === globex.id)).toHaveLength(1);
    });

    // Pins the cost of the rule above: through the port a list that really empties looks like a
    // failed read, so the old items stay for offline reads. The hub follow-up to HAL-19683 saves
    // the real empty list and changes this test on purpose.
    it("keeps a source's old items when its lists really empty while online, then it goes offline", async () => {
      addSource("Acme");
      const globex = addSource("Globex");
      const live = await readAll();

      failing.add(globex.id);
      await readAll();
      fake.goOffline(globex.id);

      expect(await readAll()).toEqual(live);
    });
  });
});
