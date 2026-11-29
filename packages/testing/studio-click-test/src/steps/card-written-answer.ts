import { customAnswerLabel, type Surface, writtenAnswerCard } from "../card-fixtures.ts";
import { type AnswerClicks, answeredAs, cardStep } from "../card-step.ts";
import {
  clickXPathWhenShown,
  foundWithin,
  lastWords,
  radioNamed,
  waitForText,
  xpathString,
} from "../screen.ts";
import { buttonLabels, screenText } from "../words.ts";
import { press } from "./card-kinds.ts";

/** What each surface writes as its answer; Paperclip must keep it as the answer's `otherText`. */
export const writtenAnswers: Readonly<Record<Surface, string>> = {
  Inbox: "Click test: the Acme rooftop.",
  Messenger: "Click test: the Acme canteen.",
};

/** How long a part of the question gets to show once the card is open. */
const partWaitMs = 10_000;

/**
 * XPaths, inside a card, for what the step reads of the written-answer question: every radio it
 * offers, the ones named "Other", and the field the picked "Other" opens.
 */
export function writtenAnswerParts(card: string): {
  readonly choices: string;
  readonly others: string;
  readonly field: string;
} {
  const question = `${card}//fieldset[@data-question=${xpathString("venue")}]`;
  return {
    choices: `${question}//input[@type='radio']`,
    others: `${question}${radioNamed(customAnswerLabel)}`,
    field: `${question}//textarea`,
  };
}

/**
 * Answers the written-answer card in writing. The question must offer its two seeded choices and
 * no more, one of them "Other", or the surface fails as `WRONG_CHOICES`: the form adding an
 * "Other" of its own to Paperclip's would make three. Picking "Other" must open the Your answer
 * field and, while it is blank, show "Write your answer to submit." beside Submit, or the surface
 * fails as `NO_WRITE_HINT`. The field then takes `answer`, and Submit sends it.
 */
function writeOther(answer: string): AnswerClicks {
  return async (context, card) => {
    const parts = writtenAnswerParts(card);
    if (!(await foundWithin(context, parts.others, partWaitMs))) {
      const text = await context.driver.pageText().catch(() => "");
      return { passed: false, code: "NO_OTHER", note: lastWords(text) };
    }
    const choices = await context.driver.count(parts.choices);
    const others = await context.driver.count(parts.others);
    if (choices !== 2 || others !== 1) {
      const note = `The question offers ${choices} choices, ${others} of them "${customAnswerLabel}", not 2 and 1.`;
      return { passed: false, code: "WRONG_CHOICES", note };
    }
    if (!(await clickXPathWhenShown(context, parts.others, partWaitMs))) {
      return { passed: false, code: "NO_OPTION", note: `No ${parts.others}.` };
    }
    const field = screenText.yourAnswer.text;
    const shown = await waitForText(context, partWaitMs, (text) =>
      text.includes(field) ? true : undefined,
    );
    if (shown.value !== true) {
      return { passed: false, code: "NO_ANSWER_FIELD", note: lastWords(shown.text) };
    }
    // The field is still blank and the one question has its pick, so Submit must say what it waits for.
    const line = screenText.writeAnswer.text;
    const said = await waitForText(context, partWaitMs, (text) =>
      text.includes(line) ? true : undefined,
    );
    if (said.value !== true) {
      return { passed: false, code: "NO_WRITE_HINT", note: lastWords(said.text) };
    }
    await context.driver.type(parts.field, answer);
    return press(buttonLabels.submit.text)(context, card);
  };
}

/** What Paperclip must have for a copy answered with `answer`: the text, as `otherText`. */
function writtenAs(answer: string) {
  return answeredAs("answered", { answers: [{ questionId: "venue", otherText: answer }] });
}

/**
 * A question card with Paperclip's custom answer (HAL-21401): each surface shows one "Other",
 * and the answer written under it reaches Paperclip as `otherText`.
 */
export const cardWrittenAnswer = cardStep({
  id: "card-written-answer",
  title: 'Cards: a question card shows one "Other" and sends the answer written under it',
  requirements: [
    "kit.question-form-written",
    "inbox.question-cards",
    "messenger.question-cards",
    "paperclip-client.question-cards",
  ],
  fixture: writtenAnswerCard,
  clicks: {
    Inbox: writeOther(writtenAnswers.Inbox),
    Messenger: writeOther(writtenAnswers.Messenger),
  },
  answered: {
    Inbox: writtenAs(writtenAnswers.Inbox),
    Messenger: writtenAs(writtenAnswers.Messenger),
  },
});
