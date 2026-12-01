import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { MessagingHub } from "./messaging-hub.ts";

/** A fake whose channel has one open ask, asked at `time` on 24 Nov 2026. */
function askingAt(idPrefix: string, time: string) {
  const fake = new FakeAgentMessaging({ now: () => new Date(`2026-11-24T${time}Z`), idPrefix });
  const source = fake.addSource({ label: `Paperclip · ${idPrefix}` });
  const ada = fake.addAgent(source.id, { name: "Ada" });
  const bo = fake.addAgent(source.id, { name: "Bo" });
  const channel = fake.addConversation(ada.id, { members: [ada.id, bo.id] });
  const work = fake.addWork(source.id, { label: "ACME-1", title: "Pick a hostname" });
  const asking = { agent: ada.id, state: "asks-you", work: work.id, since: time } as const;
  fake.addMessage(channel.id, { author: { kind: "me" }, body: "Deploy?", work: [asking] });
  const item = fake.addInboxItem(source.id, { question: "Which hostname?", work: work.id });
  return { fake, item };
}

verifies("agent-host.messaging-hub", () => {
  it("merges both providers' open asks, oldest first", async () => {
    const newer = askingAt("a", "10:05:00.000");
    const older = askingAt("b", "10:01:00.000");
    const hub = new MessagingHub({
      providers: [
        { name: "acme", messaging: newer.fake },
        { name: "globex", messaging: older.fake },
      ],
      report: () => undefined,
    });

    const asks = await hub.listOpenAsks();

    expect(asks.map((ask) => ask.item)).toEqual([older.item.id, newer.item.id]);
  });
});
