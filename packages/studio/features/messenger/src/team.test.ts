import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { Messenger } from "./messenger.ts";
import { teamOf } from "./team.ts";

/** Acme's source with chats with Mara and Chief, and Kim and Writer only in the Design channel. */
async function acmeRows() {
  const messaging = new FakeAgentMessaging({ now: () => new Date(Date.UTC(2026, 10, 29, 9)) });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const [mara, chief, kim, writer] = [
    messaging.addAgent(source.id, { name: "Mara" }),
    messaging.addAgent(source.id, { name: "Chief", activity: "working" }),
    messaging.addAgent(source.id, { name: "Kim", activity: "paused" }),
    messaging.addAgent(source.id, { name: "Writer" }),
  ].map((agent) => agent.id);
  const chats = [mara, chief].map((agent) => messaging.addConversation(agent ?? "").id);
  messaging.addConversation(kim ?? "", { title: "Design", members: [kim ?? "", writer ?? ""] });
  return { rows: await new Messenger(messaging).rows(), chats };
}

verifies("messenger.team-list", () => {
  it("lists every agent the chats' sources know, once each, by name, with its chat", async () => {
    const { rows, chats } = await acmeRows();
    const [maraChat, chiefChat] = chats;

    expect(teamOf(rows).map(({ agent, chat }) => [agent.name, agent.activity, chat])).toEqual([
      ["Chief", "working", chiefChat],
      ["Kim", "paused", undefined],
      ["Mara", "idle", maraChat],
      ["Writer", "idle", undefined],
    ]);
  });

  it("lists no one without chats", () => {
    expect(teamOf([])).toEqual([]);
  });
});
