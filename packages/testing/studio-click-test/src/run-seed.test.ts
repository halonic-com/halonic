import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import type { Call } from "./paperclip-api.ts";
import { joinCard, secretCard, toolCard } from "./run-fixtures.ts";
import {
  readRequest,
  secretNameOn,
  seedJoinRequest,
  seedSecretProposal,
  seedToolCall,
} from "./run-seed.ts";

const folders: string[] = [];

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
});

/** The seed's setup, with a fresh cards file in a folder removed after the test. */
async function setup() {
  const folder = await mkdtemp(join(tmpdir(), "click-test-runs-"));
  folders.push(folder);
  const cardsFile = join(folder, "cards.json");
  await writeFile(cardsFile, "[]");
  return { companyId: "co1", agentId: "agent-1", chatId: "chat-1", cardsFile };
}

const noWait = async () => undefined;

/** A confirmation the tool gateway posts for a call with `message`. */
function toolConfirmation(id: string, message: string) {
  return { id, payload: { toolAction: { argumentsSummaryJson: JSON.stringify({ message }) } } };
}

verifies("studio-click-test.run-card-steps", () => {
  describe("seedToolCall", () => {
    it("asks first for the tool, has the agent call it per copy, found by message", async () => {
      const seeded = await setup();
      const posts: [string, unknown][] = [];
      let asked: unknown;
      const call: Call = async (method, path, body) => {
        if (method === "POST") {
          posts.push([path, body]);
          return {};
        }
        asked ??= JSON.parse(await readFile(seeded.cardsFile, "utf8"));
        expect(path).toBe("/api/issues/chat-1/interactions");
        return [
          { id: "other", payload: { prompt: "Approve the Acme launch plan?" } },
          toolConfirmation("t2", `${toolCard.prompt} (Messenger)`),
          toolConfirmation("t1", `${toolCard.prompt} (Inbox)`),
        ];
      };
      await expect(seedToolCall(call, seeded, toolCard, noWait)).resolves.toEqual({
        Inbox: { issueId: "chat-1", id: "t1" },
        Messenger: { issueId: "chat-1", id: "t2" },
      });
      expect(posts[0]).toEqual([
        "/api/companies/co1/tools/policies",
        expect.objectContaining({
          policyType: "require_approval",
          selectors: { toolName: toolCard.tool },
        }),
      ]);
      // Each call names the chat, so a run woken without a task still posts its card there.
      expect(asked).toEqual([
        {
          tool: toolCard.tool,
          parameters: { message: `${toolCard.prompt} (Inbox)` },
          issueId: "chat-1",
        },
        {
          tool: toolCard.tool,
          parameters: { message: `${toolCard.prompt} (Messenger)` },
          issueId: "chat-1",
        },
      ]);
    });
  });

  describe("seedSecretProposal", () => {
    it("writes the batch again before a later wake, once a run emptied the file", async () => {
      const seeded = await setup();
      const atEachWake: string[] = [];
      let reads = 0;
      const call: Call = async (method, path) => {
        if (method === "POST") {
          expect(path).toBe("/api/issues/chat-1/comments");
          atEachWake.push(await readFile(seeded.cardsFile, "utf8"));
          return {};
        }
        // The run that reads the file empties it (card-agent.ts), whatever it then posts.
        await writeFile(seeded.cardsFile, "[]");
        reads += 1;
        if (reads <= 20) return [];
        return [
          { id: "s2", justification: `${secretCard.prompt} (Messenger)` },
          { id: "s1", justification: `${secretCard.prompt} (Inbox)` },
        ];
      };
      await seedSecretProposal(call, seeded, secretCard, noWait);
      expect(atEachWake).toHaveLength(2);
      for (const batch of atEachWake) expect(JSON.parse(batch)).toHaveLength(2);
    });

    it("has the agent propose a secret per copy, found by its reason", async () => {
      const seeded = await setup();
      let asked: unknown;
      const call: Call = async (method, path) => {
        if (method === "POST") return {};
        asked ??= JSON.parse(await readFile(seeded.cardsFile, "utf8"));
        expect(path).toBe("/api/companies/co1/secret-proposals");
        return [
          { id: "s2", justification: `${secretCard.prompt} (Messenger)` },
          { id: "s1", justification: `${secretCard.prompt} (Inbox)` },
        ];
      };
      await expect(seedSecretProposal(call, seeded, secretCard, noWait)).resolves.toEqual({
        Inbox: { record: "secret-proposal", id: "s1" },
        Messenger: { record: "secret-proposal", id: "s2" },
      });
      expect(asked).toEqual([
        {
          path: "/api/agents/me/secret-proposals",
          body: expect.objectContaining({
            kind: "secret",
            name: secretNameOn("Inbox"),
            justification: `${secretCard.prompt} (Inbox)`,
          }),
        },
        expect.objectContaining({
          body: expect.objectContaining({ name: secretNameOn("Messenger") }),
        }),
      ]);
    });
  });

  describe("seedJoinRequest", () => {
    it("adds a CEO, then accepts an agent invite as the joining agent, Inbox only", async () => {
      const posts: [string, unknown][] = [];
      const call: Call = async (_method, path, body) => {
        posts.push([path, body]);
        if (path.endsWith("/invites")) return { token: "tok" };
        return { id: path.endsWith("/accept") ? "j1" : "ceo" };
      };
      await expect(seedJoinRequest(call, await setup(), joinCard)).resolves.toEqual({
        Inbox: { record: "join-request", id: "j1" },
      });
      expect(posts).toEqual([
        ["/api/companies/co1/agents", expect.objectContaining({ role: "ceo" })],
        ["/api/companies/co1/invites", { allowedJoinTypes: "agent" }],
        [
          "/api/invites/tok/accept",
          { requestType: "agent", agentName: `${joinCard.prompt} (Inbox)` },
        ],
      ]);
    });
  });

  describe("readRequest", () => {
    it("reads a waiting join request as pending, an answered one as it is", async () => {
      const call: Call = async (_method, path) =>
        path.endsWith("/join-requests")
          ? [{ id: "j1", status: "pending_approval" }]
          : [{ id: "s1", status: "rejected" }];
      const joinRef = { record: "join-request", id: "j1" } as const;
      await expect(readRequest(call, "co1", joinRef)).resolves.toEqual({
        status: "pending",
        result: {},
      });
      const secretRef = { record: "secret-proposal", id: "s1" } as const;
      await expect(readRequest(call, "co1", secretRef)).resolves.toMatchObject({
        status: "rejected",
      });
    });
  });
});
