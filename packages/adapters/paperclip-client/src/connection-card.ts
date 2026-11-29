// Paperclip's "connect an app" card, kind `connection_intent` (requirement
// `paperclip-client.connection-cards`). An agent asks for an app such as GitHub, and the person
// connects it in Paperclip's own flow, so Halonic only says what is asked: the card has no prompt
// of its own, only the names in its payload. Both names are Paperclip's or the agent's text.

import { oneLine } from "./approval-text.ts";
import { type JsonRecord, text } from "./json.ts";

/** The card kind of a request to connect an app. */
export const connectionCardKind = "connection_intent";

/** What the card says when Paperclip leaves a name out. */
const connectionWords = {
  anAgent: "An agent",
  anApp: "an app",
  asks: (agent: string, app: string) => `${agent} asks to connect ${app}`,
} as const;

/** A name on one line, or `undefined` when nothing but white space is left of it. */
function nameOf(payload: JsonRecord | undefined, field: string): string | undefined {
  const name = oneLine(text(payload, field) ?? "");
  return name === "" ? undefined : name;
}

/**
 * What a `connection_intent` card asks: "Acme Clicky asks to connect GitHub".
 *
 * @example
 * connectionQuestion({ requestingAgentName: "Acme Clicky", serviceName: "GitHub" });
 * // "Acme Clicky asks to connect GitHub"
 */
export function connectionQuestion(payload: JsonRecord | undefined): string {
  return connectionWords.asks(
    nameOf(payload, "requestingAgentName") ?? connectionWords.anAgent,
    nameOf(payload, "serviceName") ?? connectionWords.anApp,
  );
}
