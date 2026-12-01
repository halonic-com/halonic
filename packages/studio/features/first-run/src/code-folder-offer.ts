import type { AiChats, ItemChat } from "@halonicjs/studio-feature-assistant/api";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import type { SampleWorkspace } from "./api.ts";

/** What Get set up shows for the open folder: the code folder's offer, or the usual three steps. */
export type OwnCardShape = "offer" | "steps";

/**
 * Whether Get set up offers "Add an agent to this folder" in place of its three steps
 * (`first-run.code-folder-offer`): only in a code folder without items. Where the app can't read
 * the folder the usual steps show; where the read fails they show too, and `report` gets the error.
 *
 * @example
 * await ownCardShape(sample, console.error); // "offer" in a code folder without items
 */
export async function ownCardShape(
  sample: Pick<SampleWorkspace, "folderItems">,
  report: (error: unknown) => void,
): Promise<OwnCardShape> {
  if (sample.folderItems === undefined) return "steps";
  try {
    const facts = await sample.folderItems();
    return facts.kind === "code-folder" && !facts.hasItems ? "offer" : "steps";
  } catch (error) {
    report(error);
    return "steps";
  }
}

/** What {@link offerChatStarter} starts the offer's chat with. */
export interface OfferChatParts {
  readonly context: WorkspaceContext;
  /** Home's chats, where the Assistant gives them. */
  readonly chats: AiChats | undefined;
  /** The side panel's chats, where the Assistant gives them. */
  readonly itemChat: ItemChat | undefined;
  /** Opens a chat in Home's content pane; absent on a phone, which has none. */
  readonly openChat: ((chatId: string) => void) | undefined;
}

/**
 * How the offer starts its chat, with `text` in the box, unsent: a new Home chat opened in Home's
 * content pane, as a chat row opens; without that pane, as on a phone, a new chat in the side
 * panel, the way a phone opens chats. `undefined` without the Assistant, so the offer can't show.
 */
export function offerChatStarter(
  parts: OfferChatParts,
): ((text: string) => Promise<void>) | undefined {
  const { context, chats, itemChat, openChat } = parts;
  if (openChat !== undefined && chats !== undefined) {
    return async (text) => openChat(await chats.newChat(context, text));
  }
  if (itemChat !== undefined) return (text) => itemChat.describe(text, context);
  return undefined;
}
