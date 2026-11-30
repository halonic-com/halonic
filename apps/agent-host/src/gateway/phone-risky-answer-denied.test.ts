import { GatewayConnection } from "@halonicjs/adapter-remote-gateway";
import {
  gatewayProtocolVersion,
  type InboxItem,
  type MessagingSource,
  type PhoneMessaging,
} from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Desktop, startDesktop } from "../messaging/desktop-messaging.test-helper.ts";
import { answered, risky } from "../messaging/risky-answer.test-helper.ts";
import { phoneWorkspaceMessaging } from "./phone-workspace.ts";

const encoder = new TextEncoder();

let desktop: Desktop | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await desktop?.close();
  desktop = undefined;
});

/** Iris's hire, whose variables hold a plain `LD_PRELOAD`, as the Paperclip provider maps it. */
const hire: InboxItem = risky("hire", "Hire an agent", {
  reach: {
    agent: "Iris",
    adapter: "process",
    env: [{ name: "LD_PRELOAD", bindsSecret: false, denied: true }],
  },
});

const online = {
  id: "paperclip:halonic",
  state: { kind: "online" },
} as unknown as MessagingSource;

/** Sends `msg-answer` for `option` after `hello`, risky answers allowed, and gives the reply frame. */
async function phoneAnswers(view: PhoneMessaging, option: string): Promise<unknown> {
  let reply: unknown;
  let settle = () => {};
  const done = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const connection = new GatewayConnection({
    source: {
      list: () => [],
      watch: () => ({ kind: "unknown-session" }),
      approvalRisk: () => undefined,
      answerApproval: async () => undefined,
      sendPrompt: async () => undefined,
    },
    policy: { allowRiskyRemotely: () => true },
    transport: {
      send: (json) => {
        if (!json.includes('"replyTo":"a1"')) return;
        reply = JSON.parse(json);
        settle();
      },
      bufferedBytes: () => 0,
      close: settle,
    },
    messaging: { view, rateLimit: { take: () => true } },
  });
  const answer = {
    type: "msg-answer",
    id: "a1",
    item: hire.id,
    answer: { kind: "option", option },
    confirmed: true,
  };
  for (const frame of [{ type: "hello", id: "h1", version: gatewayProtocolVersion }, answer]) {
    connection.receive({ binary: false, bytes: encoder.encode(JSON.stringify(frame)) });
  }
  await done;
  connection.close();
  return reply;
}

verifies("agent-host.risky-answer-denied", () => {
  describe("a paired phone's answer", () => {
    it("refuses the phone's approve of a hire with a denied variable, read fresh, and lets Reject through", async () => {
      desktop = await startDesktop();
      const workspace = await desktop.messaging.of(desktop.workspace);
      if (workspace === undefined) throw new Error("The helper's workspace isn't served.");
      // The cache still holds the item without its reach; only the fresh read shows the denied variable.
      const { reach: _reach, ...stale } = hire;
      vi.spyOn(workspace.messaging, "listInboxItems").mockResolvedValue([stale]);
      vi.spyOn(workspace.messaging, "listSources").mockResolvedValue([online]);
      const fresh = vi.spyOn(workspace, "freshInboxItem").mockResolvedValue(hire);
      const answer = vi.spyOn(workspace.messaging, "answer").mockResolvedValue(answered);
      const view = phoneWorkspaceMessaging(async () => workspace);

      expect(JSON.stringify(await phoneAnswers(view, "approve"))).toContain("bad-answer");
      expect(fresh).toHaveBeenCalledWith(hire.id);
      expect(answer).not.toHaveBeenCalled();
      expect(JSON.stringify(await phoneAnswers(view, "reject"))).not.toContain("refused");
      expect(answer).toHaveBeenCalledOnce();
    });
  });
});
