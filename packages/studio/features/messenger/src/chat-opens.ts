import type { MessagingId } from "@halonicjs/ports";
import type { ChatOpens } from "@halonicjs/studio-services";

/**
 * The hand-overs whose waiting chat has opened, so a page that starts again, as React's checks
 * start it twice, or after the workspace changed, doesn't open it twice.
 */
const pendingOpened = new WeakSet<ChatOpens>();

/**
 * Hands `open` the chats quick ask's box hands over (requirement `messenger.open-from-quick-ask`):
 * the one that opened the window, once for each set of hand-overs, then every later one, until the
 * returned function is called.
 */
export function followChatOpens(
  opens: ChatOpens,
  open: (conversation: MessagingId) => void,
): () => void {
  let stopped = false;
  const handOver = (conversation: MessagingId) => {
    if (!stopped) open(conversation);
  };
  void opens.takePending().then((pending) => {
    if (pending === undefined || stopped || pendingOpened.has(opens)) return;
    pendingOpened.add(opens);
    handOver(pending);
  });
  const stopHearing = opens.subscribe(handOver);
  return () => {
    stopped = true;
    stopHearing();
  };
}
