import {
  type AnswerResult,
  answerFitsItem,
  type InboxAnswer,
  type InboxItem,
  reachIsDenied,
} from "@halonicjs/ports";
import { needsConfirmation, offeredOption } from "./answer-confirmation.ts";
import type { WorkspaceMessaging } from "./workspace-messaging.ts";

/** What the answer checks read of a workspace's messaging. */
export type CheckedMessaging = Pick<WorkspaceMessaging, "messaging" | "freshInboxItem">;

/** The item an answer may go to, read again, or the refusal the host answers instead. */
export type AnswerCheck =
  | { kind: "go"; item: InboxItem }
  | { kind: "refused"; result: AnswerResult & { outcome: "refused" } };

/**
 * The checks every answer passes before it reaches a source, whether Studio or a paired phone
 * sent it, so the two paths can't drift apart: the item is read again (fresh from its source when
 * it is risky or `confirmed`), an item no longer listed is refused with `not-found`, and an answer
 * that doesn't fit the item (`answerFitsItem`, such as a reply with no text;
 * `agent-host.answer-fits-item`) and an approve of an option the item doesn't offer, or whose
 * reach sets a variable on row C5's deny list (`agent-host.risky-answer-denied`), are refused with
 * `bad-answer`. A failed fresh read throws, so nothing is sent on an old copy.
 */
export async function checkAnswer(
  messaging: CheckedMessaging,
  item: string,
  answer: InboxAnswer,
  confirmed: boolean,
): Promise<AnswerCheck> {
  const found = await freshItem(messaging, item, confirmed);
  if (found === undefined) return refused("not-found");
  // The port's own fit check, so an empty reply is refused here too and not only by the apps
  // (HAL-22322).
  if (!answerFitsItem(found, answer)) return refused("bad-answer");
  // An option the item doesn't offer never reaches the shell's dialog, so no page text does.
  const unoffered = answer.kind === "option" && offeredOption(found, answer.option) === undefined;
  if (unoffered && needsConfirmation(found, answer)) return refused("bad-answer");
  // Row C5: an approve that sets a denied variable is refused, as the stepper refuses the name,
  // before the shell is asked and whatever digest a send carries.
  if (needsConfirmation(found, answer) && reachIsDenied(found.reach)) return refused("bad-answer");
  return { kind: "go", item: found };
}

/**
 * The workspace's item `item`. The sources' local copy can lag behind them: an agent can resubmit
 * an approval with new variables after a revision request. So for a confirmed send, or an item the
 * copy holds as anything but `normal`, the host first reads the item's source again with a read
 * that starts now, and the person confirms, and the source gets, what the source holds now. When
 * that read fails it throws, so the caller sends nothing rather than trust the copy. The item after
 * that read comes from the sources, not the cache, which can still hold the old copy.
 */
async function freshItem(
  messaging: CheckedMessaging,
  item: string,
  confirmed: boolean,
): Promise<InboxItem | undefined> {
  const stored = (await messaging.messaging.listInboxItems()).find((each) => each.id === item);
  const normal = stored !== undefined && (stored.risk === undefined || stored.risk === "normal");
  if (!confirmed && (stored === undefined || normal)) return stored;
  return messaging.freshInboxItem(item);
}

function refused(reason: "bad-answer" | "not-found"): AnswerCheck {
  return { kind: "refused", result: { outcome: "refused", reason } };
}
