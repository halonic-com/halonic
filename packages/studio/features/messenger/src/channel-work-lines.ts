import {
  type Message,
  type MessageWork,
  type MessagingId,
  messageWorkReasonMax,
} from "@halonicjs/ports";
import { clockTime } from "@halonicjs/studio-kit";
import { agentName } from "./channel.ts";
import { channelWords } from "./channel-words.ts";
import type { ConversationRow } from "./messenger.ts";

/**
 * What a work line says about the work, which picks its icon and tone: `running` while it starts
 * or works, then `answered`, `asks-you`, `failed`, `passed-on`, or `limit` once it stopped after
 * the hand-off limit (k11b).
 */
export type WorkLineKind = "running" | "answered" | "asks-you" | "failed" | "passed-on" | "limit";

/** One work line: an icon and words, never colour alone (flow J). */
export interface WorkLine {
  readonly kind: WorkLineKind;
  readonly text: string;
  /** For a line that ended without an answer: the agent **Ask again** sends the text to, if any. */
  readonly askAgain?: MessagingId;
}

/** The hand-offs after which a message stops being passed on (K3). */
const handOffLimit = 3;

/**
 * The work lines under one of the person's messages, one per agent it went to, then the
 * hand-off limit's line once it was passed on 3 times. A state the source couldn't map, an agent
 * the source no longer lists, and a hand-off to no known agent show no line. `questions` gives an
 * open question's text by the work it belongs to.
 */
export function workLines(
  message: Message,
  row: ConversationRow,
  questions: ReadonlyMap<MessagingId, string>,
  now: Date,
): readonly WorkLine[] {
  const work = message.work ?? [];
  // A message with only files has no text to send again: the port gives back only their names.
  const askable = message.body.trim() !== "";
  const lines = work.flatMap((share) => lineOf(share, row, questions, now, askable) ?? []);
  const handOffs = work.filter((share) => share.state === "passed-on").length;
  if (handOffs >= handOffLimit) lines.push({ kind: "limit", text: channelWords.work.handOffLimit });
  return lines;
}

function lineOf(
  share: MessageWork,
  row: ConversationRow,
  questions: ReadonlyMap<MessagingId, string>,
  now: Date,
  askable: boolean,
): WorkLine | undefined {
  const agent = agentName(row, share.agent);
  if (agent === undefined) return undefined;
  const words = channelWords.work;
  switch (share.state) {
    case "starting":
      return { kind: "running", text: words.starting(agent) };
    case "working":
      return { kind: "running", text: workingText(agent, share, row, now) };
    case "answered":
      return { kind: "answered", text: words.answered(agent) };
    case "asks-you": {
      const question = share.work === undefined ? undefined : questions.get(share.work);
      return { kind: "asks-you", text: words.asksYou(agent, question) };
    }
    case "failed": {
      const reason = shownReason(share.reason);
      const text = reason === undefined ? words.closed(agent) : words.couldntFinish(agent, reason);
      return askable ? { kind: "failed", text, askAgain: share.agent } : { kind: "failed", text };
    }
    case "passed-on": {
      const to = share.passedTo === undefined ? undefined : agentName(row, share.passedTo);
      return to === undefined ? undefined : { kind: "passed-on", text: words.passedOn(agent, to) };
    }
    default:
      return undefined;
  }
}

/**
 * How long an agent has been working, or, while its source is offline, as of when the source was
 * last read: the minutes would keep counting with nothing to say the work still goes on.
 */
function workingText(agent: string, share: MessageWork, row: ConversationRow, now: Date): string {
  const state = row.source?.state;
  if (state?.kind === "offline") {
    return channelWords.work.stale(agent, clockTime(new Date(state.asOf), now));
  }
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(share.since)) / 60_000));
  return channelWords.work.working(agent, minutes);
}

/**
 * A failed line's reason as one line of plain text, cut to the port's cap; none when the source
 * gave none or only spaces. The source wrote it, so it is never read as Markdown.
 */
function shownReason(reason: string | undefined): string | undefined {
  const line = reason?.replace(/\s+/gu, " ").trim();
  if (line === undefined || line === "") return undefined;
  if (line.length <= messageWorkReasonMax) return line;
  return `${line.slice(0, messageWorkReasonMax - 1)}…`;
}
