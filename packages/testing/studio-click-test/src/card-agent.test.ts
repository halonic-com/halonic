import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { cardAgentConfig, refusalsFileOf } from "./card-seed.ts";

const run = promisify(execFile);
const servers: Server[] = [];
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
  );
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
});

/** A loopback Paperclip whose tool calls answer `toolAnswer`; it records each request. */
async function fakePaperclip(toolAnswer: { status: number; json: unknown }) {
  const requests: { url: string; body: string }[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const url = request.url ?? "";
    requests.push({ url, body: Buffer.concat(chunks).toString("utf8") });
    const session = url === "/api/tool-gateway/sessions";
    const { status, json } = session ? { status: 201, json: { token: "gw-1" } } : toolAnswer;
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  return { url: `http://127.0.0.1:${port}`, requests };
}

/** Runs the agent the way the seeded agent's config does, with one tool call in its cards file. */
async function runAgent(paperclipUrl: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "click-test-agent-"));
  folders.push(folder);
  const cardsFile = join(folder, "cards.json");
  const call = { tool: "echo", parameters: { message: "hi" }, issueId: "chat-1" };
  await writeFile(cardsFile, JSON.stringify([call]));
  const config = cardAgentConfig(cardsFile);
  const env = {
    ...process.env,
    ...(config["env"] as Record<string, string>),
    PAPERCLIP_API_URL: paperclipUrl,
    PAPERCLIP_API_KEY: "agent-key",
    PAPERCLIP_RUN_ID: "run-1",
  };
  await run(String(config["command"]), config["args"] as string[], { env, windowsHide: true });
  return cardsFile;
}

/** What the agent wrote to its refusals file; nothing when it wrote none. */
async function refusals(cardsFile: string): Promise<string> {
  return readFile(refusalsFileOf(cardsFile), "utf8").catch(() => "");
}

verifies("studio-click-test.run-card-steps", () => {
  describe("card-agent", () => {
    it("opens its tool session on the chat and keeps a held call out of the refusals", async () => {
      const paperclip = await fakePaperclip({ status: 409, json: { code: "approval_required" } });
      const cardsFile = await runAgent(paperclip.url);
      const session = paperclip.requests.find((each) => each.url.endsWith("/sessions"));
      expect(JSON.parse(session?.body ?? "")).toEqual({ issueId: "chat-1" });
      expect(await refusals(cardsFile)).toBe("");
      expect(await readFile(cardsFile, "utf8")).toBe("[]");
    });

    it("writes a refused tool call with Paperclip's answer to the refusals file", async () => {
      const answer = { code: "approval_path_missing" };
      const paperclip = await fakePaperclip({ status: 409, json: answer });
      const cardsFile = await runAgent(paperclip.url);
      expect(await refusals(cardsFile)).toBe(
        `refused tool echo (run run-1): HTTP 409 ${JSON.stringify(answer)}\n`,
      );
    });
  });
});
