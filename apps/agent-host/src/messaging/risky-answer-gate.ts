import { callAppRule } from "@halonicjs/adapter-app-rules";
import type { ApprovalDesk, ApprovalOutcome } from "@halonicjs/app";
import type { InboxAnswer, InboxItem } from "@halonicjs/ports";
import { type CheckedMessaging, checkAnswer } from "./answer-checks.ts";
import { type AnswerConfirmation, answerDigest, confirmationOf } from "./answer-confirmation.ts";

/**
 * How long the person has to answer a risky approve on the desk: 90 seconds. The page's answer
 * waits on the desk, and Studio's shell gives a host call 120 seconds, so the desk ends it first
 * and the page gets the host's answer rather than a timeout.
 */
export const riskyAnswerWaitMs = 90_000;

/** The approval desk a risky answer waits on, and how long it waits. */
export interface RiskyAnswerGate {
  desk: Pick<ApprovalDesk, "request">;
  waitMs: number;
}

/**
 * Asks the desk before a risky answer goes (`agent-host.approval-desk-gate`): publishes
 * `approval.requested` with the shell's question for the whole confirmation and its digest and waits for a signed answer. A yes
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
    question: deskQuestion(confirmation),
    digest: confirmation.digest,
    waitMs: gate.waitMs,
    currentDigest: async () => {
      const checked = await checkAnswer(messaging, item.id, answer, true);
      // A refused item gives no digest, so no yes can match it.
      return checked.kind === "go" ? answerDigest(checked.item, answer) : "";
    },
  });
}

/**
 * The question for `confirmation` as the shell builds it (`risky_answer` in the app's rules): who
 * asks and what, what the approve reaches, the note and the option, never only the first line.
 */
function deskQuestion(confirmation: AnswerConfirmation): string {
  const reply = { error: { kind: "needs_confirmation" }, confirmation };
  const answer = callAppRule("risky_answer", { status: 409, reply, body: {} });
  const asked = "ok" in answer ? answer.ok : undefined;
  if (typeof asked === "object" && asked !== null && "question" in asked) {
    const { question } = asked as { question: unknown };
    if (typeof question === "string") return question;
  }
  throw new Error("app-rules answered risky_answer without a question");
}
