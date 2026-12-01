import type {
  InboxItem,
  Message,
  MessagingId,
  MessagingSource,
  MessagingSync,
  SyncCollection,
} from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { StoredAgentMessaging } from "./stored-agent-messaging.ts";
import type { SyncPersistence } from "./sync-persistence.ts";

const source = "acme";
const asOf = "2026-11-29T09:00:00.000Z";

/** Nothing saved: these tests read only what the store holds in memory. */
const persistence: SyncPersistence = {
  load: async () => undefined,
  save: async () => {},
  clear: async () => {},
};

/** An invented Acme approval asking `question`. */
function item(question: string): InboxItem {
  return {
    id: "acme:approval:1",
    source,
    from: { kind: "agent", agent: "acme:ada", name: "Ada" },
    question,
    options: [{ id: "approve", label: "Approve" }],
    risk: "normal",
    attachments: [],
    createdAt: asOf,
    state: { kind: "open" },
  };
}

/** A collection that lists nothing. */
function empty<Item extends { id: MessagingId }>(name: string): SyncCollection<Item> {
  return { name, mapping: "1", read: async () => ({ kind: "all", items: [], removed: [], asOf }) };
}

/** A provider whose Acme source is `online` until a test flips it, as a cut line would. */
class FlippingProvider extends FakeAgentMessaging {
  kind: "online" | "offline" = "online";
  listFails = false;
  /** Set, a message read flips the source to it, as the shared reader does on any request. */
  messagesFlipTo: "online" | "offline" | undefined;
  messagesFail = false;

  override async listSources(): Promise<readonly MessagingSource[]> {
    if (this.listFails) throw new Error("The source list can't be read");
    const state = { kind: this.kind, asOf };
    return [{ id: source, provider: "paperclip", label: "Paperclip · Acme", state }];
  }

  override async listMessages(conversation: MessagingId): Promise<readonly Message[]> {
    if (this.messagesFlipTo !== undefined) this.kind = this.messagesFlipTo;
    if (this.messagesFail) throw new Error("Paperclip can't be reached");
    return super.listMessages(conversation);
  }
}

/**
 * The source's collections, whose inbox answers what `inbox` holds; while `failing` is set, the
 * read flips the provider to `onFail` and throws, as a source that stops answering does.
 */
function acmeSync(live: FlippingProvider) {
  const state = {
    inbox: [item("Hire Iris")] as readonly InboxItem[],
    failing: false,
    flipTo: undefined as "online" | "offline" | undefined,
  };
  const sync: MessagingSync = {
    agents: empty("agents"),
    conversations: empty("conversations"),
    work: empty("work"),
    inbox: {
      name: "inbox",
      mapping: "1",
      read: async () => {
        if (state.flipTo !== undefined) live.kind = state.flipTo;
        if (state.failing) throw new Error("Paperclip answered 503");
        return { kind: "all", items: state.inbox, removed: [], asOf };
      },
    },
  };
  return { state, sync };
}

/** A stored source over a flipping provider, read once so later reads start from a full copy. */
async function readOnce() {
  const live = new FlippingProvider();
  const { state, sync } = acmeSync(live);
  const stored = new StoredAgentMessaging({ source, persistence, warn: () => {}, live, sync });
  await stored.refresh();
  return { live, state, stored };
}

/** How many times the source is named on `changes` while `action` runs. */
async function pushesDuring(
  stored: StoredAgentMessaging,
  action: () => Promise<void>,
): Promise<number> {
  const changes = stored.changes()[Symbol.asyncIterator]();
  await action();
  let count = 0;
  // A queued name answers `next` at once; an empty queue leaves it waiting, and the marker wins.
  while ((await Promise.race([changes.next(), Promise.resolve("none" as const)])) !== "none") {
    count += 1;
  }
  await changes.return?.();
  return count;
}

// The banner and the offline wording show as soon as the engine names the source (HAL-21511).
verifies("agent-host.agent-messaging-offline", () => {
  describe("a source whose state flips is named on changes", () => {
    it("names it once when a failed read takes it offline, and still throws", async () => {
      const { live, state, stored } = await readOnce();
      state.failing = true;
      state.flipTo = "offline";

      const pushes = await pushesDuring(stored, () =>
        expect(stored.refresh()).rejects.toThrow("503"),
      );

      expect(live.kind).toBe("offline");
      expect(pushes).toBe(1);
    });

    it("names it once when a read with nothing new brings it back online", async () => {
      const { live, state, stored } = await readOnce();
      live.kind = "offline";
      state.flipTo = "online";

      expect(await pushesDuring(stored, () => stored.refreshNow())).toBe(1);
    });

    // A Studio read that meets the dropped source first must wake the long polls too (HAL-22604).
    it("names it once when a failed read that isn't the sync takes it offline, and still throws", async () => {
      const { live, stored } = await readOnce();
      live.messagesFlipTo = "offline";
      live.messagesFail = true;

      const pushes = await pushesDuring(stored, () =>
        expect(stored.listMessages("acme:chat:1")).rejects.toThrow("can't be reached"),
      );

      expect(live.kind).toBe("offline");
      expect(pushes).toBe(1);
    });

    it("names it once when a read that isn't the sync brings it back online", async () => {
      const { live, stored } = await readOnce();
      live.messagesFlipTo = "offline";
      live.messagesFail = true;
      await pushesDuring(stored, () =>
        expect(stored.listMessages("acme:chat:1")).rejects.toThrow(),
      );
      live.messagesFlipTo = "online";
      live.messagesFail = false;

      expect(
        await pushesDuring(stored, () => stored.listMessages("acme:chat:1").then(() => {})),
      ).toBe(1);
    });

    it("doesn't name it again when the next sync finds the state a read already reported", async () => {
      const { live, state, stored } = await readOnce();
      live.messagesFlipTo = "offline";
      live.messagesFail = true;
      await pushesDuring(stored, () =>
        expect(stored.listMessages("acme:chat:1")).rejects.toThrow(),
      );
      state.failing = true;

      const pushes = await pushesDuring(stored, () =>
        expect(stored.refresh()).rejects.toThrow("503"),
      );

      expect(pushes).toBe(0);
    });
  });
});

verifies("agent-host.agent-messaging-cache", () => {
  describe("a read names the source at most once", () => {
    it("names nothing when neither its copy nor its state changed", async () => {
      const { stored } = await readOnce();

      expect(await pushesDuring(stored, () => stored.refresh())).toBe(0);
      expect(await pushesDuring(stored, () => stored.refreshNow())).toBe(0);
    });

    it("names it once, not twice, when its copy and its state both changed", async () => {
      const { state, stored } = await readOnce();
      state.inbox = [item("Hire Iris and Theo")];
      state.flipTo = "offline";

      expect(await pushesDuring(stored, () => stored.refresh())).toBe(1);
    });

    it("throws the sync's own error over a failed state read, and the state read's after a good sync", async () => {
      const { live, state, stored } = await readOnce();
      live.listFails = true;
      state.inbox = [item("Hire Iris and Theo")];

      const pushes = await pushesDuring(stored, () =>
        expect(stored.refresh()).rejects.toThrow("source list"),
      );
      expect(pushes).toBe(1);
      state.failing = true;
      await expect(stored.refreshNow()).rejects.toThrow("503");
    });
  });
});
