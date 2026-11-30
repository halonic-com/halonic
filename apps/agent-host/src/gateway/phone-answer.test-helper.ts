import { GatewayConnection } from "@halonicjs/adapter-remote-gateway";
import {
  gatewayProtocolVersion,
  type InboxAnswer,
  type MessagingSource,
  type PhoneMessaging,
} from "@halonicjs/ports";

const encoder = new TextEncoder();

/** A Paperclip source that is online, for a phone view that lists sources. */
export const online = {
  id: "paperclip:halonic",
  state: { kind: "online" },
} as unknown as MessagingSource;

/**
 * Sends `msg-answer` with `answer` to `item` after `hello`, as a paired phone does, risky answers
 * allowed, and gives the reply frame.
 */
export async function phoneAnswers(
  view: PhoneMessaging,
  item: string,
  answer: InboxAnswer,
): Promise<unknown> {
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
  const message = { type: "msg-answer", id: "a1", item, answer, confirmed: true };
  for (const frame of [{ type: "hello", id: "h1", version: gatewayProtocolVersion }, message]) {
    connection.receive({ binary: false, bytes: encoder.encode(JSON.stringify(frame)) });
  }
  await done;
  connection.close();
  return reply;
}
