import type { MessagingId } from "@halonicjs/ports";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  type ActivityRead,
  ActivityReader,
  type ActivityReads,
  activityFor,
} from "../activity-reader.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";

/** How often the panel reads while open, and while closed for the header button's dot. */
const readEveryMs = { open: 15_000, closed: 30_000 };

/**
 * The open chat's agent's activity, read every 15 seconds while the panel is open and every 30
 * while it is closed, so the header button's dot stays right. The view is worked out on each
 * render, so a new list read (this chat's `agentWorking`) shows at once.
 */
export function useActivity(
  messenger: Messenger,
  row: ConversationRow,
  open: boolean,
): ActivityRead {
  const reads = useActivityReads(messenger, [row.conversation.agent], open);
  return activityFor(reads, row, messenger.now());
}

/**
 * Reads the activity of `agents` ({@link ActivityReader}): one chat's agent, or a channel's agents,
 * as `useActivity` says. In a channel, `picked` is the agent whose view the panel shows, if any.
 */
export function useActivityReads(
  messenger: Messenger,
  agents: readonly MessagingId[],
  open: boolean,
  picked?: MessagingId,
): ActivityReads {
  // The same agents in a new array mustn't start a new read.
  const agentsKey = agents.join("\n");
  const reader = useMemo(() => new ActivityReader(messenger), [messenger]);
  const state = useSyncExternalStore(reader.subscribe, reader.snapshot);
  // A channel with no agents listed reads no runs (HAL-18567 review).
  const readNow = useCallback(
    () => reader.read(agentsKey === "" ? [] : agentsKey.split("\n"), picked),
    [reader, agentsKey, picked],
  );

  useEffect(() => {
    readNow();
    const every = setInterval(readNow, open ? readEveryMs.open : readEveryMs.closed);
    return () => clearInterval(every);
  }, [readNow, open]);
  return { ...state, readNow };
}
