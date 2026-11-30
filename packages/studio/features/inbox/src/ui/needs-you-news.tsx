import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useEffect } from "react";
import { InboxService, InboxViewStateService } from "../api.ts";
import { watchNeedsYou } from "../needs-you-news.ts";
import { itemTitle } from "./inbox-row.tsx";

/** What {@link NeedsYouNews} gets from the shell's dialog hosts. */
export interface NeedsYouNewsProps {
  readonly context: WorkspaceContext;
}

/**
 * Draws nothing. While the window is open it says "Waiting for you: …" when Needs you goes up and
 * the Inbox isn't showing, through the window's announcer (`watchNeedsYou`).
 */
export function NeedsYouNews({ context }: NeedsYouNewsProps) {
  const inbox = context.services.get(InboxService);
  const { shownRuns } = context.services.get(InboxViewStateService);
  const { announcer, shown } = context;
  useEffect(
    () =>
      watchNeedsYou(inbox, {
        shown,
        shownRuns,
        title: itemTitle,
        say: (key, text) => announcer.announceState(key, text),
      }),
    [inbox, shownRuns, announcer, shown],
  );
  return null;
}
