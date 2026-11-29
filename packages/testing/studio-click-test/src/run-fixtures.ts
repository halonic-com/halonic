// The kinds card steps seed through the seeded agent's run or an invite rather than as cards on
// a task (HAL-19002, PR 4): an "ask first" tool call, a secret proposal and a join request.

/**
 * A tool call Paperclip holds for the board's approval: a board policy sets `tool` to require
 * approval, and the seeded agent calls it twice in one run through the tool gateway. Each call
 * posts a confirmation on the agent's chat, which shows the tool and its arguments.
 */
export interface ToolFixture {
  readonly key: string;
  readonly record: "tool";
  /** One of Paperclip's built-in tools, which run in the server with no app behind them. */
  readonly tool: string;
  /** The call's `message` argument without its surface; the card shows it with the arguments. */
  readonly prompt: string;
  /** What both copies' Inbox rows say: the confirmation's own prompt, which names the tool. */
  readonly inboxRow: string;
  /** What each copy's card must show besides its arguments: the tool's name. */
  readonly details: readonly string[];
}

/**
 * A secret proposal the seeded agent makes twice in one run, which Paperclip takes only from an
 * agent's run. Its value is a placeholder, not a credential.
 */
export interface SecretFixture {
  readonly key: string;
  readonly record: "secret-proposal";
  /** The proposal's reason without its surface; the card shows it under "Why". */
  readonly prompt: string;
  /** What both copies' Inbox rows say: "New secret: " and the secret's name. */
  readonly inboxRow: string;
}

/**
 * A join request: the board makes an agent invite and the seed accepts it, as an agent that
 * wants to join would. It comes from no agent of the company, so only the Inbox shows it: the
 * Messenger shows a chat agent's own items alone (`isFromAgentOf` in `messenger`).
 */
export interface JoinFixture {
  readonly key: string;
  readonly record: "join-request";
  /** The joining agent's name without its surface; its Inbox row says it. */
  readonly prompt: string;
}

/** Paperclip's built-in echo tool, made to require approval: Approve runs it, Reject doesn't. */
export const toolCard: ToolFixture = {
  key: "tool",
  record: "tool",
  tool: "mcp-remote-fixture:echo",
  prompt: "Say hello to Acme",
  inboxRow: "Remote fixture echo",
  details: ["Remote fixture echo"],
};

/** A new secret for the Acme newsletter, with a placeholder value. */
export const secretCard: SecretFixture = {
  key: "secret",
  record: "secret-proposal",
  prompt: "Click test: the Acme newsletter needs its key",
  inboxRow: "New secret",
};

/** An agent that asks to join the company. */
export const joinCard: JoinFixture = {
  key: "join",
  record: "join-request",
  prompt: "Acme Visitor",
};

/** The labels Paperclip gives an "ask first" confirmation's options. */
export const toolOptionLabels = { approve: "Approve action", reject: "Reject action" } as const;
