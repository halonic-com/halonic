import type { ApprovalDesk, ApprovalOutcome } from "@halonicjs/app";
import type { InboxAnswer, InboxItem } from "@halonicjs/ports";
import { type CheckedMessaging, checkAnswer } from "./answer-checks.ts";
import { answerDigest, confirmationOf } from "./answer-confirmation.ts";

/** How long the person has to answer a risky approve on the desk: five minutes. */
export const riskyAnswerWaitMs = 5 * 60_000;

/** The approval desk a risky answer waits on, and how long it waits. */
export interface RiskyAnswerGate {
  desk: Pick<ApprovalDesk, "request">;
  waitMs: number;
}

/**
 * Asks the desk before a risky answer goes (`agent-host.approval-desk-gate`): publishes
 * `approval.requested` with the item's title and digest and waits for a signed answer. A yes
 * counts only while the item, read again from its source, still gives the same digest, which the
 * desk checks through `currentDigest`. A no, a timeout, another open approval or a changed item
 * is anything but `approved`, and the caller sends nothing.
 */
export function askDesk(
  gate: RiskyAnswerGate,
  messaging: CheckedMessaging,
  item: InboxItem,
  answer: InboxAnswer,
): Promise<ApprovalOutcome> {
  const confirmation = confirmationOf(item, answer);
  return gate.desk.request({
    kind: "risky-answer",
    question: confirmation.title,
    digest: confirmation.digest,
    waitMs: gate.waitMs,
    currentDigest: async () => {
      const checked = await checkAnswer(messaging, item.id, answer, true);
      // A refused item gives no digest, so no yes can match it.
      return checked.kind === "go" ? answerDigest(checked.item, answer) : "";
    },
  });
}
