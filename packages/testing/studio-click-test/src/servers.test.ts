import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { startPaperclipBoard } from "./paperclip-board.ts";
import { seedNames, seedPaperclip, testPaperclip } from "./test-paperclip.ts";
import { openSession, WebDriverError } from "./webdriver.ts";

type Handler = (request: IncomingMessage, body: string) => { status: number; json: unknown };

interface Recorded {
  readonly method: string;
  readonly url: string;
  readonly body: string;
}

const servers: Server[] = [];
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
  );
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
});

/** A file for the seeded agent's cards, in a folder removed after the test. */
async function cardsFile(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "click-test-cards-"));
  folders.push(folder);
  return join(folder, "cards.json");
}

/** A loopback HTTP server that records each request and answers with `handler`. */
async function fakeServer(handler: Handler): Promise<{ url: string; requests: Recorded[] }> {
  const requests: Recorded[] = [];
  const server = createServer(async (request: IncomingMessage, response: ServerResponse) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString("utf8");
    requests.push({ method: request.method ?? "", url: request.url ?? "", body });
    const { status, json } = handler(request, body);
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  return { url: `http://127.0.0.1:${port}`, requests };
}

let agentsSeeded = 0;

/** A test Paperclip that answers the seed with ids, and steps 8, 9 and 13's reads. */
function seededPaperclip(request: IncomingMessage): { status: number; json: unknown } {
  const url = request.url ?? "";
  if (url === "/api/approvals/a1") return { status: 200, json: { status: "approved" } };
  if (url === "/api/issues/chat1/comments") return { status: 200, json: [{ body: "hi" }] };
  if (url === "/api/cli-auth/me") {
    const live = request.headers.authorization === "Bearer live";
    return live ? { status: 200, json: { source: "board_key" } } : { status: 401, json: {} };
  }
  const ids: Record<string, string> = {
    "/api/companies": "co1",
    "/api/companies/co1/issues": "t1",
    "/api/companies/co1/approvals": "a1",
    "/api/companies/co1/labels": "lb1",
    "/api/companies/co1/chats/ag1": "chat1",
  };
  if (url === "/api/companies/co1/agents")
    return { status: 200, json: { id: `ag${++agentsSeeded}` } };
  return { status: 200, json: { id: ids[url] ?? "other" } };
}

verifies("studio-click-test.steps", () => {
  describe("openSession", () => {
    it("attaches to the app's WebView2 through debuggerAddress and speaks W3C WebDriver", async () => {
      const element = { "element-6066-11e4-a52e-4f735466cecf": "e1" };
      const answers: Record<string, unknown> = {
        "/session": { sessionId: "s1" },
        "/session/s1/element": element,
        "/session/s1/execute/sync": "Halonic Studio",
        "/session/s1/screenshot": "iVBORw==",
        "/session/s1/window/handles": ["main", 7],
        "/session/s1/title": "Home · Acme · Halonic",
        "/session/s1/elements": [element, element],
        "/session/s1/window/rect": { x: 0, y: 0, width: 1280, height: 800 },
      };
      const driverServer = await fakeServer((request) => ({
        status: 200,
        json: { value: answers[request.url ?? ""] ?? null },
      }));
      const driver = await openSession(`${driverServer.url}/`, "127.0.0.1:9222");
      await driver.click("//button");
      await driver.type("//input", "http://127.0.0.1:3199");
      expect(await driver.pageText()).toBe("Halonic Studio");
      expect([...(await driver.screenshot()).slice(0, 4)]).toEqual([137, 80, 78, 71]);
      expect(await driver.windowHandles()).toEqual(["main"]);
      expect(await driver.title()).toBe("Home · Acme · Halonic");
      expect(await driver.count("//*[@role='tab']")).toBe(2);
      expect(await driver.windowSize()).toEqual({ width: 1280, height: 800 });
      await driver.setWindowSize({ width: 1280, height: 800 });
      await driver.switchToWindow("main");
      await driver.close();
      const sent = driverServer.requests.map((request) => `${request.method} ${request.url}`);
      expect(sent).toContain("POST /session/s1/element/e1/click");
      expect(sent).toContain("DELETE /session/s1");
      const resize = driverServer.requests.find(
        (request) => request.method === "POST" && request.url === "/session/s1/window/rect",
      );
      expect(JSON.parse(resize?.body ?? "")).toEqual({ width: 1280, height: 800 });
      expect(JSON.parse(driverServer.requests[0]?.body ?? "")).toMatchObject({
        capabilities: {
          alwaysMatch: {
            browserName: "webview2",
            "ms:edgeOptions": { debuggerAddress: "127.0.0.1:9222" },
          },
        },
      });
    });

    it("takes an element by the older ELEMENT key, and shows an answer that has neither", async () => {
      let element: unknown = { ELEMENT: "e2" };
      const driverServer = await fakeServer((request) => ({
        status: 200,
        json: { value: request.url === "/session" ? { sessionId: "s1" } : element },
      }));
      const driver = await openSession(driverServer.url, "127.0.0.1:9222");
      await driver.click("//button");
      const sent = driverServer.requests.map((request) => `${request.method} ${request.url}`);
      expect(sent).toContain("POST /session/s1/element/e2/click");
      element = { other: 1 };
      await expect(driver.click("//button")).rejects.toThrow(
        'the element answer has no id: {"other":1}',
      );
    });

    it("throws the server's W3C error", async () => {
      const driverServer = await fakeServer(() => ({
        status: 500,
        json: { value: { error: "session not created", message: "no WebView2" } },
      }));
      await expect(openSession(driverServer.url, "127.0.0.1:9222")).rejects.toThrow(
        new WebDriverError("session not created", "no WebView2"),
      );
    });
  });

  describe("startPaperclipBoard", () => {
    it("passes Studio's calls through, keeps the challenge and approves it as the board", async () => {
      const paperclip = await fakeServer((request) => {
        if (request.url === "/api/cli-auth/challenges") {
          return {
            status: 201,
            json: { id: "c1", token: "t1", approvalPath: "/cli-auth/c1?token=t1" },
          };
        }
        return { status: 200, json: { approved: true } };
      });
      const board = await startPaperclipBoard(paperclip.url);
      try {
        const created = await fetch(`${board.address}/api/cli-auth/challenges`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ command: "halonic" }),
        });
        expect(created.status).toBe(201);
        expect(await created.json()).toMatchObject({ id: "c1" });
        await expect(board.approveSignIn(0, async () => undefined)).resolves.toBeUndefined();
        const approve = paperclip.requests.at(-1);
        expect(approve).toEqual({
          method: "POST",
          url: "/api/cli-auth/challenges/c1/approve",
          body: '{"token":"t1"}',
        });
      } finally {
        await board.close();
      }
    });

    it("says so when Studio started no sign-in", async () => {
      const paperclip = await fakeServer(() => ({ status: 200, json: {} }));
      const board = await startPaperclipBoard(paperclip.url);
      try {
        await expect(board.approveSignIn(2_000, async () => undefined)).resolves.toBe(
          "Studio started no sign-in on the test Paperclip.",
        );
      } finally {
        await board.close();
      }
    });

    it("keeps the key Studio sends, for the account pins step", async () => {
      const paperclip = await fakeServer(() => ({ status: 200, json: [] }));
      const board = await startPaperclipBoard(paperclip.url);
      try {
        expect(board.studioKey()).toBeUndefined();
        await fetch(`${board.address}/api/companies/c1/agents`, {
          headers: { authorization: "Bearer acme-key" },
        });
        expect(board.studioKey()).toBe("acme-key");
      } finally {
        await board.close();
      }
    });

    it("drops Studio's calls unanswered while unreachable, and passes them again after", async () => {
      const paperclip = await fakeServer(() => ({ status: 200, json: [] }));
      const board = await startPaperclipBoard(paperclip.url);
      try {
        board.setReachable(false);
        await expect(fetch(`${board.address}/api/health`)).rejects.toThrow();
        expect(paperclip.requests).toEqual([]);
        board.setReachable(true);
        expect((await fetch(`${board.address}/api/health`)).status).toBe(200);
      } finally {
        await board.close();
      }
    });

    it("ends a call already open, such as the live events stream, once unreachable", async () => {
      const held: ServerResponse[] = [];
      let requestArrived: () => void = () => undefined;
      const arrived = new Promise<void>((resolve) => {
        requestArrived = resolve;
      });
      // A stand-in Paperclip that holds its answer, as the live events stream does.
      const paperclip = createServer((_request, response) => {
        held.push(response);
        requestArrived();
      });
      servers.push(paperclip);
      await new Promise<void>((resolve) => paperclip.listen(0, "127.0.0.1", resolve));
      const address = paperclip.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      const board = await startPaperclipBoard(`http://127.0.0.1:${port}`);
      try {
        const open = fetch(`${board.address}/api/companies/co1/events`);
        // Switch only once the call is open: a call made after the switch is dropped anyway.
        await arrived;
        board.setReachable(false);
        await expect(open).rejects.toThrow();
      } finally {
        for (const response of held) response.end();
        await board.close();
      }
    });
  });
});

verifies("studio-click-test.paperclip-steps", () => {
  describe("seedPaperclip and testPaperclip", () => {
    it("seeds a company, agents, a task, a card on it and chats, then reads them back", async () => {
      agentsSeeded = 0;
      const paperclip = await fakeServer(seededPaperclip);
      const file = await cardsFile();
      const seeded = await seedPaperclip(`${paperclip.url}/`, file);
      expect(seeded).toEqual({
        companyId: "co1",
        approvalId: "a1",
        agentId: "ag1",
        chatId: "chat1",
        cardsFile: file,
      });
      // The agent posts the cards a card step asks for, none yet (HAL-19002).
      await expect(readFile(file, "utf8")).resolves.toBe("[]");
      const agent = paperclip.requests.find((request) => request.url.endsWith("/agents"));
      expect(JSON.parse(agent?.body ?? "")).toMatchObject({
        adapterConfig: {
          args: [expect.stringMatching(/card-agent\.ts$/)],
          env: { CARDS_FILE: file },
        },
      });
      // Three more agents, each with a chat, so the pins step can fill the 3 pins (HAL-21348).
      const agents = paperclip.requests.filter((request) => request.url.endsWith("/agents"));
      expect(agents.map((request) => JSON.parse(request.body).name)).toEqual([
        seedNames.agent,
        ...seedNames.otherAgents,
        ...seedNames.channelMembers,
      ]);
      // They post nothing, so the card agent's file stays its own.
      for (const other of agents.slice(1)) {
        expect(JSON.parse(other.body).adapterConfig).toEqual({
          command: process.execPath,
          args: ["-e", ""],
        });
      }
      const sent = paperclip.requests.map((request) => `${request.method} ${request.url}`);
      expect(sent.filter((each) => each.includes("/chats/"))).toHaveLength(4);
      expect(sent[0]).toBe("PATCH /api/instance/settings/experimental");
      // The task has a project, so the Inbox draws its Project line (HAL-21959).
      const project = paperclip.requests.find((request) => request.url.endsWith("/projects"));
      expect(JSON.parse(project?.body ?? "")).toMatchObject({ name: seedNames.project });
      const issue = paperclip.requests.find((request) => request.url.endsWith("/issues"));
      expect(JSON.parse(issue?.body ?? "")).toHaveProperty("projectId");
      // The channel: a label, and a task whose members line names its lead and the other member.
      const label = paperclip.requests.find((request) => request.url.endsWith("/labels"));
      expect(JSON.parse(label?.body ?? "")).toMatchObject({ name: "channel" });
      const channel = paperclip.requests
        .filter((request) => request.url.endsWith("/issues"))
        .map((request) => JSON.parse(request.body))
        .find((body) => body.title === seedNames.channel);
      expect(channel).toMatchObject({ labelIds: ["lb1"], status: "backlog" });
      const [lead, member] = [5, 6].map((number) => `ag${number}`);
      expect(channel.description).toContain(
        `<!-- halonic-channel ${JSON.stringify({ lead, members: [lead, member] })} -->`,
      );
      const approval = paperclip.requests.find((request) => request.url.endsWith("/approvals"));
      expect(JSON.parse(approval?.body ?? "")).toMatchObject({
        payload: { title: seedNames.card },
        issueIds: ["t1"],
      });
      let key: string | undefined;
      const checks = testPaperclip(paperclip.url, seeded, () => key);
      await expect(checks.approvalStatus()).resolves.toBe("approved");
      await expect(checks.chatComments()).resolves.toEqual(["hi"]);
      await expect(checks.studioKeyWorks()).resolves.toBeUndefined();
      key = "live";
      await expect(checks.studioKeyWorks()).resolves.toBe(true);
      key = "revoked";
      await expect(checks.studioKeyWorks()).resolves.toBe(false);
    });

    it("stops the seed at the first call Paperclip refuses", async () => {
      const paperclip = await fakeServer(() => ({ status: 404, json: { error: "disabled" } }));
      await expect(seedPaperclip(paperclip.url, await cardsFile())).rejects.toThrow(
        'PATCH /api/instance/settings/experimental: HTTP 404 {"error":"disabled"}',
      );
    });
  });
});
