import { type Surface, surfaces } from "../card-fixtures.ts";
import type { SeededCard } from "../card-seed.ts";
import { cardWaitMs, openInChat, openInInbox } from "../card-step.ts";
import { connectionApps } from "../connection-seed.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { lastWords, waitForText, xpathString } from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { screenText, words } from "../words.ts";

/** What a surface's copy asks, as Halonic says it: "Acme Clicky asks to connect GitHub". */
export function connectionPrompt(surface: Surface): string {
  return `${seedNames.agent}${screenText.asksToConnect.text}${connectionApps[surface].name}`;
}

/** Where a surface's copy says it is answered: "Answer in Paperclip", the same words on both. */
const answeredIn: Readonly<Record<Surface, string>> = {
  Inbox: `${screenText.answerIn.text}Paperclip`,
  Messenger: words.messengerAnswerInPaperclip,
};

/**
 * Where the step looks on one surface's copy: the innermost card that holds its prompt, the
 * Inbox's `section` or a chat's `article`, so a pane around it or the other copy doesn't count.
 */
export function connectionParts(surface: Surface) {
  const element = surface === "Inbox" ? "section" : "article";
  const holdsPrompt = `contains(string(), ${xpathString(connectionPrompt(surface))})`;
  const card = `//${element}[${holdsPrompt} and not(.//${element}[${holdsPrompt}])]`;
  return {
    /** The card, when it says "Answer in Paperclip". */
    saysWhere: `${card}[contains(string(), ${xpathString(answeredIn[surface])})]`,
    /** Anything on the card to answer with: a button, a reply field, a tick box or a list. */
    controls: `${card}//*[self::button or self::textarea or self::input or self::select]`,
  } as const;
}

/**
 * The step for a card Halonic can't answer (HAL-21370, item 10 of the board's list on HAL-19002):
 * the seeded agent asks to connect one app per surface, and each copy says who asks to connect
 * which app and "Answer in Paperclip", with nothing to answer it with. Nothing is clicked, so
 * Paperclip still has both requests pending afterwards. They stay on the agent's chat until
 * Disconnect takes them out of the Inbox.
 */
export const cardConnection: Step = {
  id: "card-connection",
  title:
    'Cards: a request to connect an app says "Answer in Paperclip", with nothing to answer here',
  requirements: [
    "inbox.answer-elsewhere",
    "messenger.answer-elsewhere",
    "paperclip-client.connection-cards",
  ],
  needs: ["connect-paperclip"],
  run: async (context) => {
    const seeded = await context.paperclip.seedConnectionRequests().then(
      (cards) => cards,
      (error: unknown) => String(error),
    );
    if (typeof seeded === "string") return { passed: false, code: "NOT_SEEDED", note: seeded };
    // Both surfaces are tried even when the first fails, so the results name each one's fault.
    const failures: { code: string; note: string }[] = [];
    for (const surface of surfaces) {
      const outcome = await shownOn(context, surface);
      if (!outcome.passed)
        failures.push({ code: outcome.code, note: `${surface}: ${outcome.note}` });
    }
    const [first] = failures;
    if (first === undefined) return stillPending(context, seeded);
    return { passed: false, code: first.code, note: failures.map((each) => each.note).join(" ") };
  },
};

/** Opens one surface's copy and checks it says where it is answered and offers no answer. */
async function shownOn(context: StepContext, surface: Surface): Promise<StepOutcome> {
  const prompt = connectionPrompt(surface);
  // Both requests sit on the agent's chat, so the Inbox lists them in the row that names the agent.
  const opened =
    surface === "Inbox"
      ? await openInInbox(context, prompt, seedNames.agent)
      : await openInChat(context);
  if (!opened.passed) return opened;
  const card = await waitForText(context, cardWaitMs, (text) =>
    text.includes(prompt) ? true : undefined,
  );
  if (card.value !== true) return { passed: false, code: "NO_CARD", note: lastWords(card.text) };
  const parts = connectionParts(surface);
  if ((await context.driver.count(parts.saysWhere)) === 0) {
    const note = `The card doesn't say "${answeredIn[surface]}". ${lastWords(card.text)}`;
    return { passed: false, code: "NO_ANSWER_IN_PAPERCLIP", note };
  }
  const controls = await context.driver.count(parts.controls);
  if (controls === 0) return { passed: true };
  const note = `The card offers ${controls} thing(s) to answer with, such as a reply field or a button. ${lastWords(card.text)}`;
  return { passed: false, code: "ANSWER_OFFERED", note };
}

/** Fails as `NOT_PENDING` when Paperclip no longer has a request waiting, naming its surface. */
async function stillPending(context: StepContext, seeded: SeededCard): Promise<StepOutcome> {
  const changed: string[] = [];
  for (const surface of surfaces) {
    const ref = seeded[surface];
    const status = ref === undefined ? "missing" : (await context.paperclip.card(ref)).status;
    if (status !== "pending") changed.push(`${surface}: Paperclip has the request ${status}.`);
  }
  if (changed.length === 0) return { passed: true };
  return { passed: false, code: "NOT_PENDING", note: changed.join(" ") };
}
