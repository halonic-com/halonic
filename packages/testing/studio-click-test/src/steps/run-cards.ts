import { answeredAs, cardStep } from "../card-step.ts";
import { joinCard, secretCard, toolCard, toolOptionLabels } from "../run-fixtures.ts";
import { buttonLabels } from "../words.ts";
import { confirmedInShell } from "./approval-cards.ts";
import { press } from "./card-kinds.ts";

/**
 * An "ask first" tool call: each copy shows the tool and the call's arguments; Approve action in
 * the Inbox, confirmed in the shell, runs the tool, and Reject action in a chat runs nothing.
 */
export const cardTool = cardStep({
  id: "card-tool",
  title: "Cards: an ask-first tool call is approved in the Inbox and rejected in the Messenger",
  requirements: [
    "inbox.agent-inbox-items",
    "messenger.inline-cards",
    "paperclip-client.approval-fields",
    "studio.src-tauri.risky-answer-confirm",
  ],
  fixture: toolCard,
  clicks: {
    Inbox: confirmedInShell(press(toolOptionLabels.approve)),
    Messenger: press(toolOptionLabels.reject),
  },
  answered: {
    Inbox: answeredAs("accepted", { toolAction: { status: "executed" } }),
    Messenger: answeredAs("rejected"),
  },
});

/** A secret proposal: Approve in the Inbox, confirmed in the shell, and Reject in a chat. */
export const cardSecret = cardStep({
  id: "card-secret",
  title: "Cards: a secret proposal is approved in the Inbox and rejected in the Messenger",
  requirements: [
    "inbox.agent-inbox-items",
    "messenger.inline-cards",
    "paperclip-client.board-requests",
    "studio.src-tauri.risky-answer-confirm",
  ],
  fixture: secretCard,
  clicks: {
    Inbox: confirmedInShell(press(buttonLabels.approve.text)),
    Messenger: press(buttonLabels.reject.text),
  },
  answered: { Inbox: answeredAs("approved"), Messenger: answeredAs("rejected") },
});

/**
 * A join request, in the Inbox only: it comes from no agent of the company, and the Messenger
 * shows a chat agent's own items alone. Approve, confirmed in the shell, approves it.
 */
export const cardJoin = cardStep({
  id: "card-join",
  title: "Cards: a join request is approved in the Inbox",
  requirements: [
    "inbox.agent-inbox-items",
    "paperclip-client.board-requests",
    "studio.src-tauri.risky-answer-confirm",
  ],
  fixture: joinCard,
  clicks: { Inbox: confirmedInShell(press(buttonLabels.approve.text)) },
  answered: { Inbox: answeredAs("approved") },
});
