import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  checkboxCard,
  promptOn,
  type Surface,
  suggestedTasksCard,
  verdictsCard,
} from "./card-fixtures.ts";
import { cardHolding, holds } from "./card-step.ts";
import { type Answers, cardStudio, statusOf } from "./card-studio.test-helper.ts";
import {
  answerField,
  answerRadio,
  cardCheckbox,
  cardSuggestedTasks,
  cardVerdicts,
  verdictReason,
} from "./steps/card-kinds.ts";
import { buttonLabels, screenText } from "./words.ts";

/** A copy whose `picks` do nothing on their own, and whose Submit leaves `status` and `result`. */
function submitting(picks: readonly string[], status: string, result: unknown): Answers {
  const pending = Object.fromEntries(picks.map((pick) => [pick, { status: "pending" }]));
  return { ...pending, [buttonLabels.submit.text]: { status, result } };
}

verifies("studio-click-test.list-card-steps", () => {
  describe("the checkbox card step", () => {
    it("seeds default picks that Paperclip's minSelected accepts", () => {
      const payload = checkboxCard.payload(checkboxCard.prompt) as {
        defaultSelectedOptionIds?: readonly string[];
        minSelected: number;
      };
      expect(payload.defaultSelectedOptionIds?.length ?? 0).toBeGreaterThanOrEqual(
        payload.minSelected,
      );
    });

    it("ticks each surface's picks, submits them, and checks Paperclip has them in any order", async () => {
      const studio = cardStudio(
        checkboxCard,
        submitting(["Email", "Blog"], "accepted", { selectedOptionIds: ["blog", "email"] }),
        submitting(["Social"], "accepted", { selectedOptionIds: ["social"], version: 1 }),
      );
      await expect(cardCheckbox.run(studio.context)).resolves.toEqual({ passed: true });
      expect(
        studio.clicks.filter((each) => ["Email", "Blog", "Social", "Submit"].includes(each)),
      ).toEqual(["Email", "Blog", "Submit", "Social", "Submit"]);
    });

    it("fails as WRONG_ANSWER, naming the Messenger, when Paperclip has another pick", async () => {
      const studio = cardStudio(
        checkboxCard,
        submitting(["Email", "Blog"], "accepted", { selectedOptionIds: ["email", "blog"] }),
        submitting(["Social"], "accepted", { selectedOptionIds: ["blog"] }),
      );
      await expect(cardCheckbox.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_ANSWER",
        note: expect.stringMatching(/^Messenger: Paperclip has .*"blog"/),
      });
    });
  });

  describe("the item verdict card step", () => {
    const item = (id: string, verdict: string, reason = "") => ({
      id,
      verdict,
      resolvedAt: "2026-11-27T16:00:00Z",
      ...(reason === "" ? {} : { reason }),
    });
    const inboxVerdicts = {
      items: [item("recap", "defer"), item("teaser", "reject", verdictReason)],
    };
    const messengerVerdicts = {
      items: [item("recap", "reject", verdictReason), item("teaser", "approve")],
    };
    const rejectedOn: Record<Surface, { id: string; label: string }> = {
      Inbox: { id: "teaser", label: "Teaser post" },
      Messenger: { id: "recap", label: "Recap post" },
    };
    /**
     * Shows the reason field of the item rejected on each surface, as the kit does once Reject
     * is picked: named after its label and the item's words, or `unnamed`.
     */
    const showReasonFields = (
      studio: ReturnType<typeof cardStudio>,
      shown: readonly Surface[],
      unnamed: readonly Surface[] = [],
    ) => {
      for (const surface of [...shown, ...unnamed]) {
        const card = cardHolding(surface, promptOn(verdictsCard, surface));
        const { id, label } = rejectedOn[surface];
        const name = unnamed.includes(surface) ? "" : `${screenText.rejectReason.text} ${label}`;
        studio.elements.set(`${card}${answerField(id, name)}`, 1);
      }
    };

    it("names the kit's note field and Paperclip's verdict reason among its requirements", () => {
      expect(cardVerdicts.requirements).toEqual(
        expect.arrayContaining(["kit.question-form-note", "paperclip-client.verdict-reason"]),
      );
    });

    it("rejects one item with its reason on each surface and passes whatever else Paperclip adds", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject", "Defer"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", messengerVerdicts),
      );
      showReasonFields(studio, ["Inbox", "Messenger"]);
      await expect(cardVerdicts.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([verdictReason, verdictReason]);
      expect(
        studio.clicks.filter((each) => ["Approve", "Reject", "Defer", "Submit"].includes(each)),
      ).toEqual(["Reject", "Defer", "Submit", "Approve", "Reject", "Submit"]);
      expect(statusOf(studio, "messenger-verdicts")).toBe("answered");
    });

    it("fails as NO_REASON_FIELD, naming the Inbox, when Reject shows no field for its reason", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject", "Defer"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", messengerVerdicts),
      );
      showReasonFields(studio, ["Messenger"]);
      await expect(cardVerdicts.run(studio.context)).resolves.toMatchObject({
        code: "NO_REASON_FIELD",
        note: expect.stringMatching(/^Inbox: No .*'teaser'.*textarea/),
      });
    });

    it("fails as NO_REASON_FIELD, naming the Inbox, when the field Reject shows has no name", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject", "Defer"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", messengerVerdicts),
      );
      showReasonFields(studio, ["Messenger"], ["Inbox"]);
      await expect(cardVerdicts.run(studio.context)).resolves.toMatchObject({
        code: "NO_REASON_FIELD",
        note: expect.stringMatching(/^Inbox: No .*'Why are you rejecting this\? Teaser post'/),
      });
    });

    it("fails as WRONG_ANSWER, naming the Messenger, when Paperclip has the Reject without its reason", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject", "Defer"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", {
          items: [item("recap", "reject"), item("teaser", "approve")],
        }),
      );
      showReasonFields(studio, ["Inbox", "Messenger"]);
      await expect(cardVerdicts.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_ANSWER",
        note: expect.stringMatching(/^Messenger: Paperclip has/),
      });
    });

    it("fails as NO_OPTION, naming the Inbox, when an item has no such verdict", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", messengerVerdicts),
      );
      showReasonFields(studio, ["Inbox", "Messenger"]);
      await expect(cardVerdicts.run(studio.context)).resolves.toMatchObject({
        code: "NO_OPTION",
        note: expect.stringMatching(/^Inbox: No .*'recap'/),
      });
    });

    it("fails as NO_BUTTON with the driver's reason when Submit can't be clicked", async () => {
      const studio = cardStudio(
        verdictsCard,
        submitting(["Reject", "Defer"], "answered", inboxVerdicts),
        submitting(["Approve", "Reject"], "answered", messengerVerdicts),
      );
      showReasonFields(studio, ["Inbox", "Messenger"]);
      // The real failure (HAL-21192): Submit is in the page text but past the card's clipped edge.
      studio.shownWithin.set(buttonLabels.submit.text, "//dialog");
      await expect(cardVerdicts.run(studio.context)).resolves.toMatchObject({
        code: "NO_BUTTON",
        note: expect.stringMatching(/^Inbox: No Submit: element not interactable/),
      });
    });

    it("finds an item's radio inside that item's question only", () => {
      expect(answerRadio("recap", "Defer")).toMatch(/^\/\/fieldset\[@data-question='recap'\]\/\//);
    });
  });

  describe("the suggested-task card step", () => {
    const made = (picked: string, skipped: string) => ({
      createdTasks: [{ clientKey: picked, issueId: "task-9" }],
      skippedClientKeys: [skipped],
    });
    const press = "Acme: write the press note";
    const survey = "Acme: send the launch survey";

    it("makes one draft on each surface and skips the other", async () => {
      const studio = cardStudio(
        suggestedTasksCard,
        submitting([press], "accepted", made("press", "survey")),
        submitting([survey], "accepted", made("survey", "press")),
      );
      await expect(cardSuggestedTasks.run(studio.context)).resolves.toEqual({ passed: true });
    });

    it("fails as WRONG_ANSWER when Paperclip made the other draft", async () => {
      const studio = cardStudio(
        suggestedTasksCard,
        submitting([press], "accepted", made("survey", "press")),
        submitting([survey], "accepted", made("survey", "press")),
      );
      await expect(cardSuggestedTasks.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_ANSWER",
        note: expect.stringMatching(/^Inbox: Paperclip has/),
      });
    });
  });
});

describe("holds", () => {
  it("matches the fields named, a list in any order, and nothing missing", () => {
    expect(
      holds({ a: 1, b: [{ id: "x", at: 2 }, { id: "y" }] }, { b: [{ id: "y" }, { id: "x" }] }),
    ).toBe(true);
    expect(holds({ b: [{ id: "x" }] }, { b: [{ id: "x" }, { id: "x" }] })).toBe(false);
    expect(holds({ b: [{ id: "x" }, { id: "y" }] }, { b: [{ id: "x" }] })).toBe(false);
    expect(holds({ a: "1" }, { a: 1 })).toBe(false);
    expect(holds(undefined, { a: 1 })).toBe(false);
  });
});
