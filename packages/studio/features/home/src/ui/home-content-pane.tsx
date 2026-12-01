import { type AiChats, AiChatsService } from "@halonicjs/studio-feature-assistant/api";
import type { HomeContentPaneProps, WorkspaceContext } from "@halonicjs/studio-shell";
import { useEffect, useRef } from "react";
import { usePinEntry } from "./use-pin-entry.tsx";

/**
 * Home's content pane (`home.content-pane`): the chat the list column opened, or Home's sections
 * while none is open, and always without the Assistant. The pane holds the open chat in Home and
 * gives it back when it shows something else or goes. When the chat leaves Home (deleted, or shown
 * in the panel or a tab), the pane shows Home's sections again. The chat's ⋮ starts with Pin chat
 * or Unpin chat (`home.pinned-chats`).
 */
export function HomeContentPane({ context, open, setOpen, sections }: HomeContentPaneProps) {
  const chats = context.services.find(AiChatsService);
  // The context is a new object on each window draw; holding keys on the chat only.
  const latest = useRef(context);
  latest.current = context;
  useEffect(() => {
    if (chats === undefined || open === undefined) return;
    return chats.open(open, latest.current);
  }, [chats, open]);
  if (chats === undefined || open === undefined) return sections;
  return (
    <OpenChat chats={chats} chatId={open} context={context} onLeave={() => setOpen(undefined)} />
  );
}

/** The open chat as the Assistant draws it, with Home's pin entry in its ⋮. */
function OpenChat({
  chats,
  chatId,
  context,
  onLeave,
}: {
  readonly chats: AiChats;
  readonly chatId: string;
  readonly context: WorkspaceContext;
  readonly onLeave: () => void;
}) {
  const pinEntry = usePinEntry(chats, chatId, context);
  return chats.render(chatId, context, onLeave, [pinEntry]);
}
