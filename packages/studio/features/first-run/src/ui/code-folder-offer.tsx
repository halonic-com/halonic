import { SetupSteps, useToastStore } from "@halonicjs/studio-kit";
import { errorReasonFor, type WorkspaceContext } from "@halonicjs/studio-shell";
import { ownCardWords, codeFolderOfferWords as words } from "../own-card-words.ts";

/** Props for {@link CodeFolderOffer}. */
export interface CodeFolderOfferProps {
  readonly context: WorkspaceContext;
  /** Starts the chat with the text in its box; see `offerChatStarter`. */
  readonly startChat: (text: string) => Promise<void>;
}

/**
 * Get set up in a code folder without items (`first-run.code-folder-offer`): one row, "Add an
 * agent to this folder", which starts a chat whose box holds those words, unsent. A chat that
 * can't start shows a danger toast with its reason, as Home's New chat does.
 */
export function CodeFolderOffer({ context, startChat }: CodeFolderOfferProps) {
  const toasts = useToastStore();
  const start = async () => {
    try {
      await startChat(words.ask);
    } catch (error) {
      const reason = errorReasonFor(error);
      // A danger toast is an alert, which a screen reader reads; announcing it too says it twice.
      if (toasts === null) context.announcer.announce(`${words.failed} ${reason}`, "assertive");
      else toasts.show({ tone: "danger", title: words.failed, text: reason });
    }
  };
  const row = {
    id: "agent",
    title: words.title,
    hint: words.hint,
    done: false,
    label: words.label,
    // One row is an offer, not step 1 of a list that isn't there.
    mark: "plus" as const,
  };
  return <SetupSteps label={ownCardWords.heading} steps={[row]} onOpen={() => void start()} />;
}
