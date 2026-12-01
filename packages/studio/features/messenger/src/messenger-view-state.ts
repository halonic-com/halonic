import type { MessagingId } from "@halonicjs/ports";
import type { Messenger } from "./messenger.ts";
import { ShownChat } from "./shown-chat.ts";

/**
 * What the Messenger's page shows and was asked to show, apart from the {@link Messenger}'s chats
 * and drafts (HAL-21571): the chat the page shows, for its window to keep, and a chat asked to show
 * again as the window reopens. None of it is saved, and another renderer brings its own. One per
 * open workspace, as `MessengerViewStateService`.
 *
 * @example
 * view.shown.watch((chat) => keep({ chat }));
 * await view.reopen("chat-1"); // asks only while the chat is still listed
 */
export class MessengerViewState {
  /** The chat the page shows, and a chat it was asked to show (`messenger.window-chat`). */
  readonly shown = new ShownChat();
  readonly #messenger: Messenger;

  constructor(messenger: Messenger) {
    this.#messenger = messenger;
  }

  /**
   * Asks the page to show the chat `id` again, as its window reopens, only while it is still
   * listed and the page hasn't opened another chat itself. Resolves whether it asked; a chat that
   * is gone leaves the chats list showing. Once `signal` aborts, it asks for nothing.
   */
  async reopen(id: MessagingId, signal?: AbortSignal): Promise<boolean> {
    const rows = await this.#messenger.rows();
    if (signal?.aborted) return false;
    const listed = rows.some((row) => row.conversation.id === id);
    return listed && this.shown.ask(id);
  }
}
