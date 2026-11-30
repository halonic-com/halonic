import type { MessageReactions, PhoneMessaging, TeamStatus } from "@halonicjs/ports";
import { type CheckedMessaging, checkAnswer } from "../messaging/answer-checks.ts";

/** The workspace a paired phone's view reads: its messaging, team status and reactions. */
export interface PhoneWorkspace extends CheckedMessaging {
  team: TeamStatus;
  reactions: MessageReactions;
}

/**
 * The host's allow-list view of its agent ports for a paired phone
 * (architecture note section 2.3 on HAL-17511). Each member is named and
 * forwarded on its own, with no spread and no proxy, so a member the hub
 * gains later never reaches a phone without a line here and its own "safe
 * from the phone" decision. `reactions` adds or removes only the person's own.
 * An answer passes the same checks as Studio's (`checkAnswer`) before it reaches the hub.
 */
export function phoneMessaging(workspace: PhoneWorkspace): PhoneMessaging {
  const { messaging, team, reactions } = workspace;
  return {
    listSources: () => messaging.listSources(),
    listAgents: () => messaging.listAgents(),
    listConversations: () => messaging.listConversations(),
    listMessages: (conversation) => messaging.listMessages(conversation),
    listInboxItems: () => messaging.listInboxItems(),
    listWork: () => messaging.listWork(),
    search: (text) => messaging.search(text),
    answer: async (item, answer) => {
      // The phone has no confirm step of its own: its Approve is the person's yes.
      const checked = await checkAnswer(workspace, item, answer, false);
      if (checked.kind === "refused") return checked.result;
      return messaging.answer(checked.item.id, answer);
    },
    // The phone sends no files, and only `to` of the options: nothing else reaches the hub.
    send: (conversation, body, _attachments, options) =>
      messaging.send(
        conversation,
        body,
        undefined,
        options?.to === undefined ? undefined : { to: options.to },
      ),
    changes: () => messaging.changes(),
    team: {
      parts: () => team.parts(),
      spend: (range) => team.spend(range),
      seats: () => team.seats(),
      pullRequests: () => team.pullRequests(),
      pullRequest: (id) => team.pullRequest(id),
      mergeQueue: () => team.mergeQueue(),
      changes: () => team.changes(),
    },
    reactions: {
      list: (conversation) => reactions.list(conversation),
      react: (message, emoji, on) => reactions.react(message, emoji, on),
    },
  };
}
