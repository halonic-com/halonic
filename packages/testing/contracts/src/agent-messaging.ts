import type { AgentMessaging } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FakeAgentMessaging } from "./fake-agent-messaging.ts";
import { offPatternMessagingIds } from "./messaging-ids.ts";

/**
 * Makes the `AgentMessaging` under test over a fake that sits behind it: a
 * test fills the fake and calls the port. For the fake itself the port is the
 * fake; for a transport, such as the server's routes, it is the client.
 */
export type MakeAgentMessaging = (fake: FakeAgentMessaging) => Promise<AgentMessaging>;

/** A source with an agent, a conversation with one message, an open item and a piece of work. */
function fill(fake: FakeAgentMessaging) {
  const source = fake.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const chief = fake.addAgent(source.id, { name: "Chief" });
  const coder = fake.addAgent(source.id, { name: "Coder" });
  const chat = fake.addConversation(chief.id);
  fake.addMessage(chat.id, { body: "Ship the page?" });
  const item = fake.addInboxItem(source.id, { question: "Ship it?" });
  fake.addWork(source.id, { label: "ACME-1", title: "Ship the page" });
  return { source, chief, coder, chat, item };
}

/**
 * The reader's first change. A reader that connects over a transport sees
 * only the changes made once it is connected, so this keeps making one until
 * the reader sees it; a change it sees twice does no harm.
 */
async function firstChange(
  reader: AsyncIterator<string>,
  change: () => void,
): Promise<IteratorResult<string>> {
  const next = reader.next();
  let seen = false;
  void next.then(() => {
    seen = true;
  });
  while (!seen) {
    change();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return next;
}

/**
 * The contract every `AgentMessaging` passes, whatever carries it
 * (requirements `contracts.agent-messaging`, `contracts.agent-messaging-questions`,
 * `contracts.agent-messaging-closed`, `contracts.agent-messaging-ids`,
 * `contracts.agent-messaging-sent-back` and `contracts.agent-messaging-open-asks`): each call of the port gives what the fake behind it holds, refusals keep their reason, files keep their
 * bytes, and `changes` names the source that changed.
 */
export function agentMessagingContract(name: string, make: MakeAgentMessaging): void {
  async function setUp() {
    const fake = new FakeAgentMessaging();
    const filled = fill(fake);
    return { fake, port: await make(fake), ...filled };
  }

  verifies("contracts.agent-messaging", () => {
    describe(`AgentMessaging contract: ${name}`, () => {
      it("lists what the source holds", async () => {
        const { fake, port, chat } = await setUp();

        expect(await port.listSources()).toEqual(await fake.listSources());
        expect(await port.listAgents()).toEqual(await fake.listAgents());
        expect(await port.listConversations()).toEqual(await fake.listConversations());
        expect(await port.listMessages(chat.id)).toEqual(await fake.listMessages(chat.id));
        expect(await port.listInboxItems()).toEqual(await fake.listInboxItems());
        expect(await port.listWork()).toEqual(await fake.listWork());
        expect(await port.search("Ship")).toEqual(await fake.search("Ship"));
        expect(await port.listOpenAsks()).toEqual(await fake.listOpenAsks());
      });

      it("answers an item once, and keeps a refusal's reason", async () => {
        const { port, item } = await setUp();

        const answered = await port.answer(item.id, { kind: "option", option: "yes" });
        const again = await port.answer(item.id, { kind: "reply", text: "No" });
        const missing = await port.answer("no-such-item", { kind: "option", option: "yes" });

        expect(answered.outcome).toBe("answered");
        expect(again).toMatchObject({ outcome: "already-answered", by: { kind: "me" } });
        expect(missing).toEqual({ outcome: "refused", reason: "not-found" });
      });

      it("refuses an action result for an item that isn't an action item", async () => {
        const { port, item } = await setUp();

        const result = await port.answer(item.id, {
          kind: "action-result",
          outcome: "declined",
          steps: [],
        });

        expect(result).toEqual({ outcome: "refused", reason: "bad-answer" });
      });

      it("sends a message with a file to one agent, and reads the file's bytes back", async () => {
        const { port, chat, chief } = await setUp();
        const bytes = new Uint8Array([0, 1, 2, 250, 255]);

        const sent = await port.send(
          chat.id,
          "Here it is",
          [{ name: "a.png", type: "image/png", bytes }],
          {
            to: [chief.id],
          },
        );
        if (sent.outcome !== "sent") throw new Error(`the send was ${sent.outcome}`);
        const [file] = sent.message.attachments;
        const read = await port.readAttachment(file?.id ?? "");

        expect(sent.message).toMatchObject({
          body: "Here it is",
          author: { kind: "me" },
          to: [chief.id],
        });
        expect(read).toEqual({ outcome: "read", type: "image/png", bytes });
      });

      it("refuses every write to an offline source with offline", async () => {
        const { fake, port, source, chat, item } = await setUp();
        fake.goOffline(source.id);

        expect(await port.answer(item.id, { kind: "option", option: "yes" })).toEqual({
          outcome: "refused",
          reason: "offline",
        });
        expect(await port.send(chat.id, "Hello")).toEqual({
          outcome: "refused",
          reason: "offline",
        });
      });

      it("starts a channel, leaves and joins it, and changes its members", async () => {
        const { port, chief, coder } = await setUp();

        const started = await port.startChannel("Launch", [chief.id, coder.id], chief.id);
        if (started.outcome !== "done") throw new Error(`the start was ${started.outcome}`);
        const channel = started.conversation.id;
        const left = await port.leaveChannel(channel);
        const browsed = await port.browseChannels();
        const joined = await port.joinChannel(channel);
        const changed = await port.setMembers(channel, [chief.id, coder.id], coder.id);
        const tooFew = await port.startChannel("Alone", [chief.id], chief.id);

        expect([left.outcome, joined.outcome]).toEqual(["done", "done"]);
        expect(browsed.map((each) => each.id)).toEqual([channel]);
        expect(changed).toMatchObject({ outcome: "done", conversation: { agent: coder.id } });
        expect(tooFew).toEqual({ outcome: "refused", reason: "bad-members" });
      });

      it("names the source that changed to a reader", async () => {
        const { fake, port, source } = await setUp();
        const reader = port.changes()[Symbol.asyncIterator]();

        const first = await firstChange(reader, () => {
          fake.addInboxItem(source.id, { question: "Hire Ana?" });
        });

        expect(first).toEqual({ done: false, value: source.id });
        await reader.return?.();
      });
    });
  });

  verifies("contracts.agent-messaging-questions", () => {
    describe(`AgentMessaging contract, questions: ${name}`, () => {
      it("answers an item's questions only with answers, and no other item with them", async () => {
        const { fake, port, source, item } = await setUp();
        const asking = fake.addInboxItem(source.id, {
          question: "Two open decisions",
          options: [],
          questions: [
            {
              id: "repo",
              prompt: "Where does the code live?",
              selection: "single",
              required: true,
              options: [
                { id: "separate", label: "A separate repo" },
                { id: "mono", label: "The monorepo" },
              ],
            },
            {
              id: "phase",
              prompt: "What goes into phase 2?",
              selection: "multiple",
              required: false,
              options: [
                { id: "tests", label: "Tests" },
                { id: "docs", label: "Docs" },
              ],
            },
          ],
        });
        const answers = {
          kind: "answers",
          answers: [
            { question: "repo", options: ["separate"] },
            { question: "phase", options: ["tests", "docs"] },
          ],
        } as const;

        const option = await port.answer(asking.id, { kind: "option", option: "separate" });
        const toPlain = await port.answer(item.id, answers);
        const answered = await port.answer(asking.id, answers);
        const [listed] = (await port.listInboxItems()).filter((each) => each.id === asking.id);

        expect(option).toEqual({ outcome: "refused", reason: "bad-answer" });
        expect(toPlain).toEqual({ outcome: "refused", reason: "bad-answer" });
        expect(answered.outcome).toBe("answered");
        expect(listed?.questions).toEqual(asking.questions);
        expect(listed?.state).toMatchObject({ kind: "answered", answer: answers });
      });
    });
  });

  verifies("contracts.agent-messaging-closed", () => {
    describe(`AgentMessaging contract, closed items: ${name}`, () => {
      it("lists an item closed elsewhere with why, when and who, and takes no answer to it", async () => {
        const { fake, port, item } = await setUp();
        const ada = { kind: "person", name: "Ada" } as const;

        fake.closeElsewhere(item.id, "cancelled", ada);
        const [listed] = (await port.listInboxItems()).filter((each) => each.id === item.id);
        const result = await port.answer(item.id, { kind: "option", option: "yes" });

        const closedAt = "2026-11-24T10:00:00.000Z";
        expect(listed?.state).toEqual({ kind: "closed", reason: "cancelled", closedAt, by: ada });
        expect(result).toEqual({ outcome: "closed", reason: "cancelled", closedAt });
      });

      it("lists an item whose time ran out with no one named", async () => {
        const { fake, port, item } = await setUp();

        fake.closeElsewhere(item.id, "expired");
        const [listed] = (await port.listInboxItems()).filter((each) => each.id === item.id);

        expect(listed?.state).toEqual({
          kind: "closed",
          reason: "expired",
          closedAt: "2026-11-24T10:00:00.000Z",
        });
      });
    });
  });

  verifies("contracts.agent-messaging-ids", () => {
    describe(`AgentMessaging contract, ids: ${name}`, () => {
      it("lists only ids that follow gatewayMessagingIdPattern", async () => {
        const { port, chat, chief } = await setUp();
        const file = { name: "a.png", type: "image/png", bytes: new Uint8Array([1]) };
        await port.send(chat.id, "Here it is", [file], { to: [chief.id] });

        expect(await offPatternMessagingIds(port)).toEqual([]);
      });
    });
  });

  verifies("contracts.agent-messaging-sent-back", () => {
    describe(`AgentMessaging contract, sent-back items: ${name}`, () => {
      const ada = { kind: "person", name: "Ada" } as const;
      const answeredAt = "2026-11-24T10:00:00.000Z";
      const sentBack = {
        kind: "answered",
        by: ada,
        answer: { kind: "option", option: "request-changes", note: "Lower the budget" },
        answeredAt,
        sentBack: true,
      } as const;
      const stateOf = async (port: AgentMessaging, id: string) =>
        (await port.listInboxItems()).find((each) => each.id === id)?.state;

      it("lists a sent-back item as answered with `sentBack`, on every list", async () => {
        const { fake, port, item } = await setUp();

        fake.settleElsewhere(item.id, sentBack);

        expect(await stateOf(port, item.id)).toEqual(sentBack);
        expect(await stateOf(port, item.id)).toEqual(sentBack);
      });

      it("lists it as open under the same id, without `sentBack`, once it is put again", async () => {
        const { fake, port, item } = await setUp();

        fake.settleElsewhere(item.id, sentBack);
        await stateOf(port, item.id);
        fake.settleElsewhere(item.id, { kind: "open" });

        expect(await stateOf(port, item.id)).toEqual({ kind: "open" });
      });

      it("lists its final state without `sentBack` once it ends", async () => {
        const { fake, port, item } = await setUp();
        const approve = { kind: "option", option: "approve" } as const;

        fake.settleElsewhere(item.id, sentBack);
        await stateOf(port, item.id);
        fake.answerElsewhere(item.id, ada, approve);

        expect(await stateOf(port, item.id)).toEqual({
          kind: "answered",
          by: ada,
          answer: approve,
          answeredAt,
        });
      });
    });
  });

  verifies("contracts.agent-messaging-open-asks", () => {
    describe(`AgentMessaging contract, open asks: ${name}`, () => {
      it("lists a channel's open ask, and none once its item is answered", async () => {
        const { fake, port, source, chief, coder } = await setUp();
        const channel = fake.addConversation(chief.id, { members: [chief.id, coder.id] });
        const since = "2026-11-24T10:00:00.000Z";
        const work = fake.addWork(source.id, { label: "ACME-2", title: "Pick a hostname" });
        const asking = { agent: chief.id, state: "asks-you", work: work.id, since } as const;
        fake.addMessage(channel.id, { author: { kind: "me" }, body: "Deploy?", work: [asking] });
        const item = fake.addInboxItem(source.id, { question: "Which hostname?", work: work.id });

        const asks = await port.listOpenAsks();
        await port.answer(item.id, { kind: "option", option: "yes" });

        const ask = { conversation: channel.id, source: source.id, agent: chief.id, item: item.id };
        expect(asks).toEqual([{ ...ask, askedAt: item.createdAt }]);
        expect(await port.listOpenAsks()).toEqual([]);
      });
    });
  });
}
