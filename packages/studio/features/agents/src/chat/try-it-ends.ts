import type { ChatAnswerEnd } from "@halonicjs/app";
import { detailsOf, isFolderNotOpen, unexplainedReason } from "@halonicjs/studio-shell";
import type { ReplyEnd } from "./transcript.ts";
import { tryItWords } from "./try-it-words.ts";

/** Reads a sentence out through the shell's announcer. */
export type Announce = (text: string, politeness?: "polite" | "assertive") => void;

/** How the chat service's end reads in the transcript. */
export function replyEndOf(end: ChatAnswerEnd): ReplyEnd {
  switch (end.reason) {
    case "answered":
      return { kind: "answered" };
    case "stopped":
      return { kind: "stopped" };
    case "turn-limit":
      return { kind: "turn-limit", turns: end.turns };
    case "failed":
      return {
        kind: "failed",
        reason: end.error.message,
        toolsRan: end.toolsRan,
        // No key stored and a key turned away are one reason, as on a failed run (microcopy 15.3).
        ...(end.cause?.reason === "key-refused" && { needsKey: true }),
      };
  }
}

/**
 * An answer the host couldn't give: the engine not answering is D4's stop, the shell's refusal of
 * a folder that isn't open a failure Halonic can't explain (its words hold a path, UX check S4),
 * anything else a failure with its own words.
 */
export function failureOf(error: unknown, toolsRan: boolean, name: string): ReplyEnd {
  const kind = (error as { kind?: unknown } | null)?.kind;
  if (kind === "unavailable") return { kind: "engine-stopped", toolsRan };
  if (isFolderNotOpen(error)) {
    const details = detailsOf(tryItWords.replyFailed(name, unexplainedReason), error);
    return { kind: "failed", reason: unexplainedReason, toolsRan, details };
  }
  const reason = error instanceof Error ? error.message : String(error);
  return { kind: "failed", reason, toolsRan };
}

/** Says once how a reply ended: politely when it's done or stopped, assertively when it failed. */
export function announceEnd(end: ReplyEnd, name: string, announce: Announce): void {
  switch (end.kind) {
    case "answered":
      announce(tryItWords.replied(name));
      return;
    case "stopped":
      announce(tryItWords.stoppedByYou);
      return;
    case "turn-limit":
      announce(tryItWords.turnLimit(name, end.turns));
      return;
    case "failed":
    case "engine-stopped":
      announce(tryItWords.endedBadly(name, end), "assertive");
      return;
  }
}
