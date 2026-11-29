import { ManualClock, MemoryScheduler } from "@halonicjs/adapter-memory";
import {
  MessagingPollLoop,
  type MessagingPorts,
  messagingPathPrefix,
  polledMessagingPorts,
} from "@halonicjs/host-server";
import type { InboxAnswer, InboxItem, MessagingId } from "@halonicjs/ports";
import { serverPairingSecretName } from "@halonicjs/ports";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { type Desktop, startDesktop } from "./desktop-messaging.test-helper.ts";
import { approve, risky } from "./risky-answer.test-helper.ts";

let desktop: Desktop | undefined;

const canary = "acme-adapter-config-canary-41d0";

afterEach(async () => {
  await desktop?.close();
  desktop = undefined;
});

/**
 * A paired server as `serve` runs it: its one poll loop over its Paperclip, whose lists every
 * desktop's read answers from, behind the messaging routes the desktop calls. Its Paperclip lists
 * one hire, `hire`, which a test changes as an agent resubmitting it would. The hire also carries
 * a field the port doesn't name, as a server's answer could, holding {@link canary}.
 */
class PairedServer {
  readonly paperclip = new FakeAgentMessaging();
  readonly loop: MessagingPollLoop;
  readonly ports: MessagingPorts;
  /** Each answer that reached the server's Paperclip. */
  readonly answers: InboxAnswer[] = [];
  polls = 0;
  failing = false;
  hire: InboxItem;

  constructor() {
    const source = this.paperclip.addSource({ label: "Paperclip · Acme" });
    const hire = risky("hire", "Hire an agent", {
      source: source.id,
      reach: {
        agent: "Iris",
        adapter: "process",
        env: [{ name: "ACME_DEPLOY_TOKEN", bindsSecret: false }],
      },
    });
    this.hire = Object.assign(hire, { adapterConfig: { env: { ACME_DEPLOY_TOKEN: canary } } });
    this.paperclip.listInboxItems = async () => [this.hire];
    this.paperclip.answer = async (_item: MessagingId, answer: InboxAnswer) => {
      this.answers.push(answer);
      return { outcome: "answered", answeredAt: "2026-11-24T14:01:00.000Z" };
    };
    const clock = new ManualClock("2026-11-24T14:00:00.000Z");
    this.loop = new MessagingPollLoop({
      source: this.paperclip,
      refresh: async () => {
        this.polls += 1;
        if (this.failing) throw new Error("Paperclip is down");
      },
      // No timer is ever due: the test lets no time pass, so no poll runs on its own.
      createScheduler: (listener) =>
        Object.assign(new MemoryScheduler(listener, clock), { close: async () => {} }),
      clock,
      report: () => {},
    });
    this.ports = polledMessagingPorts(this.loop);
  }

  /** The routes the desktop's `ServerAgentMessaging` calls, over {@link ports}. */
  readonly fetch = async (request: Request): Promise<Response> => {
    const call = new URL(request.url).pathname.slice(messagingPathPrefix.length);
    const { port } = this.ports;
    if (call === "sources") return Response.json({ items: await port.listSources() });
    if (call === "inbox-items") return Response.json({ items: await port.listInboxItems() });
    if (call === "refresh-now") {
      return this.ports.refreshNow().then(
        () => new Response(null, { status: 204 }),
        () => Response.json({ code: "messaging_failed" }, { status: 502 }),
      );
    }
    if (call === "answer") {
      const { item, answer } = (await request.json()) as { item: string; answer: InboxAnswer };
      return Response.json({ result: await port.answer(item, answer) });
    }
    return Response.json({ items: [] });
  };
}

/** The desktop with its workspace's messaging engine set to `server`, after the server's first sync. */
async function pairedWith(server: PairedServer) {
  desktop = await startDesktop();
  const on = desktop;
  // The desktop sends every request for the server's address to `on.server.fetch`.
  Object.assign(on.server, { fetch: server.fetch });
  const { key } = await on.setting.read(on.workspace);
  await on.keychain.set(serverPairingSecretName(key), on.server.token);
  await on.setting.useServer(on.workspace, on.server.address);
  await server.loop.start();
  const item = (await on.studio.listInboxItems()).find((each) => each.risk === "risky");
  const check = await on.transport.request("POST /v1/messaging/answer", {
    workspace: on.workspace,
    item: item?.id,
    answer: approve,
  });
  const { digest } = (check.body as { confirmation: { digest: string } }).confirmation;
  const confirm = () =>
    on.shell("POST /v1/messaging/answer-confirmed", {
      workspace: on.workspace,
      item: item?.id,
      answer: approve,
      digest,
    });
  return { on, item, confirm };
}

verifies("agent-host.risky-answer-confirm", () => {
  describe("on a paired server", () => {
    it("sends a confirmed approve of a hire unchanged since the person saw it, and only the port's fields reach the confirmation", async () => {
      const server = new PairedServer();
      const { on, item, confirm } = await pairedWith(server);
      const workspace = await on.messaging.of(on.workspace);

      const fresh = item === undefined ? undefined : await workspace?.freshInboxItem(item.id);
      const reply = await confirm();

      expect(fresh?.reach).toEqual(server.hire.reach);
      expect(JSON.stringify(fresh)).not.toContain(canary);
      expect(reply).toMatchObject({ status: 200, body: { result: { outcome: "answered" } } });
      expect(server.answers).toEqual([approve]);
      expect(on.answers.join("\n")).not.toContain(canary);
    });

    it("reads Paperclip again at the confirmed send, so a hire whose env changed isn't sent", async () => {
      const server = new PairedServer();
      const { on, item, confirm } = await pairedWith(server);
      // The agent resubmits the hire with another variable after the server's first sync; the
      // server's poll loop doesn't run before the send.
      server.hire = {
        ...server.hire,
        reach: { ...server.hire.reach, env: [{ name: "ACME_ROOT_TOKEN", bindsSecret: false }] },
      };
      const pollsBefore = server.polls;

      const reply = await confirm();

      expect(reply).toMatchObject({ status: 409, body: { error: { kind: "item_changed" } } });
      expect(server.answers).toEqual([]);
      expect(server.polls).toBe(pollsBefore + 1);
      const again = await on.transport.request("POST /v1/messaging/answer", {
        workspace: on.workspace,
        item: item?.id,
        answer: approve,
      });
      expect(again).toMatchObject({
        status: 409,
        body: {
          confirmation: { reach: { env: [{ name: "ACME_ROOT_TOKEN", bindsSecret: false }] } },
        },
      });
    });

    it("sends nothing, with 502, when the server can't read Paperclip again", async () => {
      const server = new PairedServer();
      const { confirm } = await pairedWith(server);
      server.failing = true;

      const reply = await confirm();

      expect(reply).toMatchObject({ status: 502, body: { error: { kind: "messaging_failed" } } });
      expect(server.answers).toEqual([]);
    });
  });
});
