import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  customAnswerLabel,
  promptOn,
  type Surface,
  surfaces,
  writtenAnswerCard,
} from "../card-fixtures.ts";
import { cardHolding } from "../card-step.ts";
import { type Answers, cardStudio, statusOf } from "../card-studio.test-helper.ts";
import type { FakeStudio } from "../fake-studio.test-helper.ts";
import { buttonLabels, screenText } from "../words.ts";
import { cardWrittenAnswer, writtenAnswerParts, writtenAnswers } from "./card-written-answer.ts";

/**
 * A copy whose "Other" opens the Your answer field and shows Submit's "Write your answer to
 * submit."; its Submit leaves `answer` on Paperclip. Without `opensField` or `saysLine`, that part
 * never shows.
 */
function writing(
  answer: Readonly<Record<string, unknown>>,
  opensField = true,
  saysLine = true,
): Answers {
  const field = opensField ? screenText.yourAnswer.text : "";
  const line = saysLine ? screenText.writeAnswer.text : "";
  return {
    [customAnswerLabel]: { status: "pending", shows: `${field} ${line}` },
    [buttonLabels.submit.text]: { status: "answered", result: { answers: [answer] } },
  };
}

/** The answer Paperclip keeps for a surface: its custom-answer option and the text written. */
function kept(surface: Surface): Readonly<Record<string, unknown>> {
  return {
    questionId: "venue",
    optionIds: ["paperclip_custom_answer"],
    otherText: writtenAnswers[surface],
  };
}

/** Draws the question on `surface` with `choices` radios, `others` of them named "Other". */
function drawQuestion(studio: FakeStudio, surface: Surface, choices = 2, others = 1): void {
  const parts = writtenAnswerParts(cardHolding(surface, promptOn(writtenAnswerCard, surface)));
  studio.elements.set(parts.choices, choices);
  studio.elements.set(parts.others, others);
}

/** A Studio with the written-answer card on both surfaces, each drawn with its two choices. */
function writtenStudio(inbox = writing(kept("Inbox")), messenger = writing(kept("Messenger"))) {
  const studio = cardStudio(writtenAnswerCard, inbox, messenger);
  for (const surface of surfaces) drawQuestion(studio, surface);
  return studio;
}

verifies("studio-click-test.written-answer-card-step", () => {
  describe("the written-answer card step", () => {
    it("names the kit's requirement and seeds Paperclip's custom answer as the one free-text option", () => {
      expect(cardWrittenAnswer.requirements).toContain("kit.question-form-written");
      expect(writtenAnswerCard.payload("Where?")).toEqual({
        version: 1,
        questions: [
          {
            id: "venue",
            prompt: "Where?",
            selectionMode: "single",
            required: true,
            allowOther: true,
            options: [
              { id: "office", label: "The office" },
              { id: "paperclip_custom_answer", label: "Other", freeText: true },
            ],
          },
        ],
      });
    });

    it("picks Other, writes each surface's answer, submits, and checks Paperclip has it as otherText", async () => {
      const studio = writtenStudio();
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([writtenAnswers.Inbox, writtenAnswers.Messenger]);
      const answering = [customAnswerLabel, buttonLabels.submit.text];
      expect(studio.clicks.filter((each) => answering.includes(each))).toEqual([
        ...answering,
        ...answering,
      ]);
      expect(statusOf(studio, "messenger-written-answer")).toBe("answered");
    });

    it("fails as WRONG_CHOICES, naming the Inbox, when the question shows Other twice", async () => {
      const studio = writtenStudio();
      drawQuestion(studio, "Inbox", 3, 2);
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_CHOICES",
        note: 'Inbox: The question offers 3 choices, 2 of them "Other", not 2 and 1.',
      });
      expect(studio.typed).toEqual([writtenAnswers.Messenger]);
    });

    it("fails as WRONG_CHOICES when both of the question's two choices are named Other", async () => {
      const studio = writtenStudio();
      drawQuestion(studio, "Inbox", 2, 2);
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_CHOICES",
        note: 'Inbox: The question offers 2 choices, 2 of them "Other", not 2 and 1.',
      });
      expect(studio.typed).toEqual([writtenAnswers.Messenger]);
    });

    it("fails as WRONG_CHOICES when the form adds a choice of its own to Paperclip's Other", async () => {
      const studio = writtenStudio();
      drawQuestion(studio, "Messenger", 3, 1);
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_CHOICES",
        note: expect.stringMatching(/^Messenger: The question offers 3 choices, 1 of them/),
      });
    });

    it("fails as NO_OTHER, with the screen's words, when the question shows no Other", async () => {
      const studio = writtenStudio();
      drawQuestion(studio, "Inbox", 1, 0);
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_OTHER",
        note: expect.stringContaining(`Inbox: ${promptOn(writtenAnswerCard, "Inbox")}`),
      });
    });

    it("fails as NO_OPTION, writing nothing, when the click on Other never lands", async () => {
      // The radio is drawn, but the Inbox copy has no "Other" to click, so the fake refuses it.
      const submitOnly = { [buttonLabels.submit.text]: { status: "answered" } };
      const studio = writtenStudio(submitOnly);
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_OPTION",
        note: expect.stringMatching(/^Inbox: /),
      });
      expect(studio.typed).toEqual([writtenAnswers.Messenger]);
    });

    it("waits for the Other radio when the Inbox draws it only on a later read", async () => {
      const studio = writtenStudio();
      const inboxCard = cardHolding("Inbox", promptOn(writtenAnswerCard, "Inbox"));
      const { others } = writtenAnswerParts(inboxCard);
      // Not a sleep hook: opening the Inbox sleeps before the step looks, so the radio would be
      // there at the first read. The first look itself finds nothing instead.
      const count = studio.context.driver.count;
      let looks = 0;
      Object.assign(studio.context.driver, {
        count: async (xpath: string) => {
          if (xpath !== others) return count(xpath);
          looks += 1;
          return looks === 1 ? 0 : count(xpath);
        },
      });
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(looks).toBeGreaterThan(1);
      expect(studio.typed).toEqual([writtenAnswers.Inbox, writtenAnswers.Messenger]);
    });

    it("waits for the Your answer field when it shows only after the click on Other", async () => {
      const studio = writtenStudio(writing(kept("Inbox"), false));
      const field = screenText.yourAnswer.text;
      // The Inbox's "Other" opens no field; the field comes with the first sleep after its click,
      // which is the field wait's own.
      Object.assign(studio.context, {
        sleep: async () => {
          const main = studio.windows.get("main");
          if (main === undefined || !studio.clicks.includes(customAnswerLabel)) return;
          if (!main.text.includes(field)) main.text += ` ${field}`;
        },
      });
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([writtenAnswers.Inbox, writtenAnswers.Messenger]);
    });

    it("fails as NO_ANSWER_FIELD, writing nothing, when Other opens no field", async () => {
      const studio = writtenStudio(writing(kept("Inbox"), false));
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_ANSWER_FIELD",
        note: expect.stringMatching(/^Inbox: /),
      });
      expect(studio.typed).toEqual([writtenAnswers.Messenger]);
    });

    it("fails as NO_WRITE_HINT, writing nothing, when Submit never says to write the answer", async () => {
      // The Inbox's "Other" opens the field, but the line beside Submit never shows.
      const studio = writtenStudio(writing(kept("Inbox"), true, false));
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_WRITE_HINT",
        note: expect.stringMatching(/^Inbox: /),
      });
      expect(studio.typed).toEqual([writtenAnswers.Messenger]);
    });

    it("fails as WRONG_ANSWER, naming the Messenger, when Paperclip has the option without the text", async () => {
      const lost = { questionId: "venue", optionIds: ["paperclip_custom_answer"] };
      const studio = writtenStudio(writing(kept("Inbox")), writing(lost));
      await expect(cardWrittenAnswer.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_ANSWER",
        note: expect.stringMatching(/^Messenger: Paperclip has .*not .*the Acme canteen/),
      });
    });
  });
});
