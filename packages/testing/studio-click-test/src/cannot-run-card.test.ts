import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { cannotRunDetails, cannotRunPrompt } from "./cannot-run-seed.ts";
import { button, type FakeStudio, fakeStudio } from "./fake-studio.test-helper.ts";
import { cannotRunParts, cardCannotRun, declineFault } from "./steps/cannot-run-card.ts";
import { screenText } from "./words.ts";

/** What the open card shows: its text, and how many of each part the step counts. */
interface DrawnCard {
  readonly text?: string;
  readonly parts?: Partial<Record<keyof typeof cannotRunParts, number>>;
}

const cardText = `${cannotRunPrompt} ${screenText.cannotRunTitle.text} ${screenText.notOneStepper.text} ${screenText.decline.text}`;

/**
 * A connected Studio whose Inbox lists the can't-run card; its row opens the card as `drawn`
 * says, by default with the reasons in the body and Decline alone in the foot, in view.
 */
function cannotRunStudio({ text = cardText, parts = {} }: DrawnCard = {}): FakeStudio {
  const studio = fakeStudio("Acme");
  const main = () => studio.windows.get("main") ?? { text: "", buttons: new Map() };
  button(studio, "main", screenText.places.text, () => {
    button(studio, "main", screenText.inbox.text, () => {
      main().text = `Needs you ${cannotRunPrompt}`;
      button(studio, "main", cannotRunPrompt, () => {
        main().text = text;
      });
    });
  });
  const drawn = { card: 1, reasonsInBody: 1, reasonsInFoot: 0, decline: 1, otherControls: 0 };
  for (const [part, count] of Object.entries({ ...drawn, ...parts })) {
    studio.elements.set(Reflect.get(cannotRunParts, part), count);
  }
  studio.rects.set(cannotRunParts.card, { x: 0, y: 56, width: 800, height: 544 });
  studio.rects.set(cannotRunParts.decline, { x: 16, y: 540, width: 88, height: 40 });
  return studio;
}

verifies("studio-click-test.cannot-run-card-step", () => {
  describe("the can't-run card step", () => {
    it("names both requirements and passes when Decline sits alone in the foot, in view", async () => {
      expect(cardCannotRun.requirements).toEqual([
        "inbox.agent-action-items",
        "inbox.cannot-run-reach",
        "action-steppers.stepper-items",
        "paperclip-client.stepper-requests",
      ]);
      const studio = cannotRunStudio();
      await expect(cardCannotRun.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.cards?.get("inbox-cannot-run")).toEqual({ status: "pending", result: null });
      expect(studio.clicks).toContain(cannotRunPrompt);
    });

    it("fails as CANNOT_RUN_PARTS when the reasons sit in the foot", async () => {
      const studio = cannotRunStudio({ parts: { reasonsInBody: 0, reasonsInFoot: 1 } });
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "CANNOT_RUN_PARTS",
        note: expect.stringContaining("no reasons in the body, the reasons in the foot"),
      });
    });

    it("fails as CANNOT_RUN_PARTS when the card also offers the written reply's Send answer", async () => {
      const studio = cannotRunStudio({
        text: `${cardText} Your answer Send answer`,
        parts: { otherControls: 2 },
      });
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "CANNOT_RUN_PARTS",
        note: expect.stringContaining("another control besides Decline"),
      });
    });

    it("fails as CANNOT_RUN_PARTS when the foot has no Decline", async () => {
      const studio = cannotRunStudio({ parts: { decline: 0 } });
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "CANNOT_RUN_PARTS",
        note: expect.stringContaining("no Decline in the foot"),
      });
    });

    it("seeds a card whose text is 20 plain paragraphs, so its body has to scroll", () => {
      const paragraphs = cannotRunDetails.split("\n\n");
      expect(paragraphs).toHaveLength(20);
      expect(paragraphs.every((line) => !/[[\]`(<]/.test(line))).toBe(true);
    });

    it("fails as DECLINE_OUT_OF_VIEW when Decline ends under the card's bottom edge", async () => {
      const studio = cannotRunStudio();
      studio.rects.set(cannotRunParts.decline, { x: 16, y: 580, width: 88, height: 40 });
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "DECLINE_OUT_OF_VIEW",
        note: "Decline isn't wholly inside the card (card 800×544 at 0,56, Decline 88×40 at 16,580, window 800 × 600).",
      });
    });

    it("fails as NO_CANNOT_RUN when the card opens as a plain approval", async () => {
      const studio = cannotRunStudio({ text: `${cannotRunPrompt} Accept Reject` });
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "NO_CANNOT_RUN",
        note: expect.stringContaining(cannotRunPrompt),
      });
    });

    it("fails as NOT_SEEDED when Paperclip refuses the card", async () => {
      const studio = cannotRunStudio();
      studio.cards = undefined;
      await expect(cardCannotRun.run(studio.context)).resolves.toMatchObject({
        code: "NOT_SEEDED",
        note: expect.stringContaining("refused"),
      });
    });
  });

  describe("declineFault", () => {
    const cardBox = { x: 0, y: 56, width: 800, height: 900 };
    it("names a Decline inside the card but under the window's bottom edge", () => {
      const decline = { x: 16, y: 800, width: 88, height: 40 };
      expect(declineFault(cardBox, decline, { width: 800, height: 600 })).toMatch(
        /^Decline isn't wholly inside the window/,
      );
    });
  });
});
