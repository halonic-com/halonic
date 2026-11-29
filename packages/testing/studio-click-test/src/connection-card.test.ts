import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import type { Surface } from "./card-fixtures.ts";
import type { CardRef } from "./card-seed.ts";
import { seedConnectionRequests } from "./connection-seed.ts";
import { button, type FakeStudio, fakeStudio } from "./fake-studio.test-helper.ts";
import { messengerWindowLabel } from "./main-window.ts";
import type { Call } from "./paperclip-api.ts";
import { rowsContaining } from "./screen.ts";
import { cardConnection, connectionParts, connectionPrompt } from "./steps/connection-card.ts";
import { clickTestSteps } from "./steps.ts";
import { seedNames } from "./test-paperclip.ts";
import { screenText } from "./words.ts";

const answerIn = "Answer in Paperclip";

/** What one surface's copy shows: its text, and how many of each part the step counts. */
interface DrawnCopy {
  readonly text?: string;
  readonly saysWhere?: number;
  readonly controls?: number;
}

/**
 * A connected Studio whose Inbox lists both requests in the agent's row and whose Messenger chat
 * shows them; each surface's copy is drawn as `drawn` says, by default with "Answer in Paperclip"
 * and no control.
 */
function connectionStudio(drawn: Partial<Record<Surface, DrawnCopy>> = {}): FakeStudio {
  const studio = fakeStudio("Acme");
  const textOn = (surface: Surface) =>
    drawn[surface]?.text ?? `${connectionPrompt(surface)} ${answerIn}`;
  const main = () => studio.windows.get("main") ?? { text: "", buttons: new Map() };
  button(studio, "main", screenText.places.text, () => {
    button(studio, "main", screenText.inbox.text, () => {
      main().text = `Needs you 2 cards from ${seedNames.agent}`;
      studio.elements.set(rowsContaining(seedNames.agent), 1);
      button(studio, "main", seedNames.agent, () => {
        main().text = textOn("Inbox");
        button(studio, "main", screenText.backToInbox.text);
      });
    });
  });
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      studio.shortcuts.push(name);
      const chat = { text: `${seedNames.agent} ${textOn("Messenger")}`, buttons: new Map() };
      // The fake names a window by its label, and the shortcut opens Messenger's.
      studio.windows.set(messengerWindowLabel, chat);
      button(studio, messengerWindowLabel, seedNames.agent);
    },
  });
  for (const surface of ["Inbox", "Messenger"] as const) {
    const parts = connectionParts(surface);
    studio.elements.set(parts.saysWhere, drawn[surface]?.saysWhere ?? 1);
    studio.elements.set(parts.controls, drawn[surface]?.controls ?? 0);
  }
  return studio;
}

const folders: string[] = [];

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
});

/** The seed's setup, with a fresh cards file in a folder removed after the test. */
async function setup() {
  const folder = await mkdtemp(join(tmpdir(), "click-test-connections-"));
  folders.push(folder);
  const cardsFile = join(folder, "cards.json");
  await writeFile(cardsFile, "[]");
  return { companyId: "co1", agentId: "agent-1", chatId: "chat-1", cardsFile };
}

/** A connection card as Paperclip lists it on a task. */
function connectionCard(id: string, serviceName: string, status = "pending") {
  const payload = { serviceName, requestingAgentName: seedNames.agent };
  return { id, kind: "connection_intent", status, payload };
}

const noWait = async () => undefined;

verifies("studio-click-test.connection-card-step", () => {
  describe("the connection request step", () => {
    it("comes right after the join request's step and needs Connect Paperclip", () => {
      const ids = clickTestSteps.map((step) => step.id);
      expect(ids[ids.indexOf("card-join") + 1]).toBe("card-connection");
      expect(cardConnection.needs).toEqual(["connect-paperclip"]);
      expect(cardConnection.requirements).toEqual([
        "inbox.answer-elsewhere",
        "messenger.answer-elsewhere",
        "paperclip-client.connection-cards",
      ]);
    });

    it("asks to connect GitHub in the Inbox and Linear in the chat", () => {
      expect(connectionPrompt("Inbox")).toBe("Acme Clicky asks to connect GitHub");
      expect(connectionPrompt("Messenger")).toBe("Acme Clicky asks to connect Linear");
    });

    it("passes when both copies say Answer in Paperclip with no control, and leaves both pending", async () => {
      const studio = connectionStudio();
      await expect(cardConnection.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.cards?.get("inbox-connection")?.status).toBe("pending");
      expect(studio.cards?.get("messenger-connection")?.status).toBe("pending");
      // It opens the agent's row and the agent's chat, and clicks nothing on either card.
      expect(studio.clicks.filter((name) => name === seedNames.agent)).toHaveLength(2);
      expect(studio.shortcuts).toHaveLength(1);
    });

    it("fails as ANSWER_OFFERED when the Inbox copy has a reply field and Send answer", async () => {
      const text = `${connectionPrompt("Inbox")} Your answer Send answer ${answerIn}`;
      const studio = connectionStudio({ Inbox: { text, controls: 2 } });
      await expect(cardConnection.run(studio.context)).resolves.toMatchObject({
        code: "ANSWER_OFFERED",
        note: expect.stringMatching(/^Inbox: The card offers 2 thing\(s\) to answer with/),
      });
    });

    it("fails as NO_ANSWER_IN_PAPERCLIP when the chat copy says Open in Paperclip", async () => {
      const text = `${connectionPrompt("Messenger")} Open in Paperclip`;
      const studio = connectionStudio({ Messenger: { text, saysWhere: 0 } });
      await expect(cardConnection.run(studio.context)).resolves.toMatchObject({
        code: "NO_ANSWER_IN_PAPERCLIP",
        note: expect.stringMatching(/^Messenger: The card doesn't say "Answer in Paperclip"\./),
      });
    });

    it("fails as NO_ROW when no row shows the Inbox copy, and still checks the chat's", async () => {
      const studio = connectionStudio({
        Inbox: { text: `${seedNames.agent} Another title` },
        Messenger: { controls: 1 },
      });
      const outcome = await cardConnection.run(studio.context);
      expect(outcome).toMatchObject({ code: "NO_ROW" });
      expect(outcome.passed ? "" : outcome.note).toMatch(
        /^Inbox: [\s\S]* Messenger: The card offers 1/,
      );
    });

    it("fails as NOT_PENDING when Paperclip expired a request after both copies showed", async () => {
      const studio = connectionStudio();
      const read = studio.context.paperclip.card;
      Object.assign(studio.context.paperclip, {
        card: async (ref: CardRef) =>
          ref.id === "messenger-connection" ? { status: "expired", result: null } : read(ref),
      });
      await expect(cardConnection.run(studio.context)).resolves.toEqual({
        passed: false,
        code: "NOT_PENDING",
        note: "Messenger: Paperclip has the request expired.",
      });
    });

    it("fails as NOT_SEEDED when the agent never posts the requests", async () => {
      const studio = connectionStudio();
      studio.cards = undefined;
      await expect(cardConnection.run(studio.context)).resolves.toMatchObject({
        code: "NOT_SEEDED",
        note: expect.stringContaining("never posted the connection requests"),
      });
    });
  });

  describe("seedConnectionRequests", () => {
    it("has the agent ask for one app per surface, and finds each card on its chat", async () => {
      const seeded = await setup();
      let asked: unknown;
      const call: Call = async (method, path) => {
        if (method === "POST") {
          expect(path).toBe("/api/issues/chat-1/comments");
          return {};
        }
        asked ??= JSON.parse(await readFile(seeded.cardsFile, "utf8"));
        expect(path).toBe("/api/issues/chat-1/interactions");
        return [
          { id: "other", kind: "request_confirmation", status: "pending", payload: {} },
          connectionCard("c2", "Linear"),
          connectionCard("c1", "GitHub"),
        ];
      };
      await expect(seedConnectionRequests(call, seeded, noWait)).resolves.toEqual({
        Inbox: { issueId: "chat-1", id: "c1" },
        Messenger: { issueId: "chat-1", id: "c2" },
      });
      expect(asked).toEqual([{ connect: "github" }, { connect: "linear" }]);
      expect(await readFile(seeded.cardsFile, "utf8")).toBe("[]");
    });

    it("takes the second run's pending cards when a second wake expired the first run's", async () => {
      const seeded = await setup();
      const call: Call = async (method) => {
        if (method === "POST") return {};
        return [
          connectionCard("old-github", "GitHub", "expired"),
          connectionCard("old-linear", "Linear", "expired"),
          connectionCard("new-github", "GitHub"),
          connectionCard("new-linear", "Linear"),
        ];
      };
      await expect(seedConnectionRequests(call, seeded, noWait)).resolves.toEqual({
        Inbox: { issueId: "chat-1", id: "new-github" },
        Messenger: { issueId: "chat-1", id: "new-linear" },
      });
    });

    it("throws when only one of the two cards ever comes", async () => {
      const seeded = await setup();
      const call: Call = async (method) =>
        method === "POST" ? {} : [connectionCard("c1", "GitHub")];
      await expect(seedConnectionRequests(call, seeded, noWait)).rejects.toThrow(
        "the agent never posted the connection requests",
      );
    });
  });
});
