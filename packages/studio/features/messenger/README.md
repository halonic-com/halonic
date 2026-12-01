# @halonicjs/studio-feature-messenger

The Messenger feature of the Studio: one conversation per agent, read from the engine's
`AgentMessaging` (ADR `docs/adr/2026-11-24-agent-messaging.md`), in one list. Each row counts the
agent's messages the person hasn't read, and a violet dot after its name marks a card or question
waiting. What was read is kept on the device per source (`ReadMarks`, in the app's `PreferenceStore`, not in the
port), so it outlives a restart; a row offers Mark as read or Mark as unread on hover, and the open
chat's ··· menu offers Mark as unread and Pin chat. Up to 3 pinned chats show first, under
"Pinned", kept on the device too (`ChatPins`, in the `PreferenceStore`). A pin whose source isn't shown
(another account's, or a connection removed from Connections) is kept but takes none of the 3
places, so each account keeps its own 3; past 30 pins in all, the oldest such pin goes first. An
agent's bubbles are tinted in its own colour, one of six from the kit's theme
(`bg-agent-*`). The search icon over the list, or Ctrl+K inside the Messenger, finds chats by name or
message; in a chat, Ctrl+F opens a find bar. "Needs you" at the top of the list opens every card and
question waiting across the chats, oldest first. It sends through `AgentMessaging.send`, keeps a
draft per conversation, and keeps the draft unsent while the conversation's source is offline or signed out. It never sees a provider's
own types, IDs or addresses: it gets the port from `AgentMessagingService` in `studio/services`.

Messages are written by agents, so the kit's `ChatText` draws them: no raw HTML, scripts, images or
`javascript:` links, and web links open in the browser with their address shown.

An open card with `answerElsewhere`, one Halonic can't take an answer to (such as Paperclip's card that asks to connect an app), shows what it asks with no answer buttons and doesn't say that answering here answers it in the Inbox. Its one link says "Answer in Paperclip" instead of "Open in Paperclip"; with no page to link to it says "Answer in Paperclip" as plain words (requirement `messenger.answer-elsewhere`).

A channel is one conversation with several agents of one source. Its box says who a message goes
to: the lead, or the members the person picked with `@`, which become chips. Only a pick names an
agent; text is never read as a name or an instruction. Each message shows its author as the source
gives it, and the person's messages show one work line per agent they went to.

**New ▾** above the list starts a channel (a name, 2 to 8 agents of one source, and a lead) or
browses the channels the person isn't in, to join one. A channel's header shows its Members, where
the person adds and removes agents and picks the lead, and **Leave channel**, which asks once.
Before an agent is added to a channel with messages, the Messenger says the agent will read them,
and changes nothing until the person confirms.

The Messenger shows in two places. Halonic Messenger, its own window, draws the list beside the
chat on one framed panel. In the Studio window its rail entry opens the page at `messenger`, on
the desktop and on a phone (`messenger.rail-entry`): from 900px the window draws the chats in its
one list column (`MessengerListColumn`) and the page is the chat alone (`MessengerTabPage`); under
900px and on a phone the page draws its own list, one pane at a time. The list and the page are
two views with no parent of their own, so the chats as the page read them, the pins and the tab's
open chat are shared (`ui/shared-state.ts`, and the shell's open item for the tab): nothing is read
twice, and the page says what a pin or Leave did (`messenger.framed-list`). Beside Overview and
Spend and seats, which the entry holds, the window keeps the chats in its list column with no
Messenger page drawn; the list reads the chats itself then, and a row opens Messenger's page. The
Studio tab takes no chat quick ask hands over: those belong to the Messenger's own window.

In the Studio window's list column, the Team shows below the chats in place of the sidebar's Team
group: one row per agent the chats' sources know, with what it is doing, which opens its chat
(`messenger.team-list`, `ui/team-list.tsx`). The Messenger's own window and a page that draws its
own list show the chats alone.

- **Layer:** studio
- **Owner:** elena
- **Public API:** `@halonicjs/studio-feature-messenger` (the feature) and `@halonicjs/studio-feature-messenger/api` (`MessengerService`, and `MessengerViewStateService` for the chat the page shows and a chat to show again as its window reopens, kept apart from the `Messenger`, HAL-21571)
- **Requirements:** `messenger.conversations`, `messenger.chat-search`, `messenger.find-in-chat`, `messenger.needs-you`, `messenger.channel-authority`, `messenger.author-from-source`, `messenger.channel-messages`, `messenger.channel-create`, `messenger.members`

## Example

```ts
const messenger = services.get(MessengerService);
const waiting = await messenger.rows("waiting");
const chat = waiting[0];
if (chat !== undefined) {
  messenger.setDraft(chat.conversation.id, "On it");
  await messenger.sendDraft(chat.conversation.id, chat);
}
```
