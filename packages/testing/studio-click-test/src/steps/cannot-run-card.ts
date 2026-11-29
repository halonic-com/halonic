import { cannotRunPrompt } from "../cannot-run-seed.ts";
import { cardWaitMs, openInInbox } from "../card-step.ts";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { buttonNamed, lastWords, waitForText, xpathString } from "../screen.ts";
import type { Rect, WindowSize } from "../webdriver.ts";
import { screenText } from "../words.ts";

/**
 * The open card, its body and its foot (`inbox.cannot-run-reach`): the innermost `section` that
 * holds the prompt, so a pane around it doesn't count, then its two parts in order.
 */
const card = `//section[contains(string(), ${xpathString(cannotRunPrompt)}) and not(.//section[contains(string(), ${xpathString(cannotRunPrompt)})])]`;

/** Where the step looks on the open card. */
export const cannotRunParts = {
  card,
  /** The reasons' title, in the body, the card's one scroll area. */
  reasonsInBody: `${card}/div[1]//*[contains(text(), ${xpathString(screenText.cannotRunTitle.text)})]`,
  /** The reasons' title anywhere in the foot, where it must not be. */
  reasonsInFoot: `${card}/div[2]//*[contains(text(), ${xpathString(screenText.cannotRunTitle.text)})]`,
  decline: `${card}/div[2]${buttonNamed(screenText.decline.text)}`,
  /**
   * Any control in the card besides **Decline**: an answer the card must hide, such as Accept,
   * Reject or the written reply's box and **Send answer** (`inbox.agent-action-items`).
   */
  otherControls: `${card}//*[(self::button or self::textarea or self::input or self::select) and not(normalize-space()=${xpathString(screenText.decline.text)})]`,
} as const;

/**
 * Step 27 (HAL-21313): a card pinning a request of two steppers, which the Inbox opens only one
 * of, shows as the agent's card with the reasons Halonic can't run it, in the body, and only
 * **Decline**, in the foot, wholly inside the card and the 800 × 600 window. The card's text is
 * long enough that its body must scroll in that window, so Decline stays in view only while the
 * body, not the card, is the scroll area. It leaves the card
 * open: Disconnect, next, takes it out of the Inbox.
 */
export const cardCannotRun: Step = {
  id: "card-cannot-run",
  title: "Cards: a card Halonic can't run offers only Decline, in view, its reasons in the body",
  requirements: [
    "inbox.agent-action-items",
    "inbox.cannot-run-reach",
    "action-steppers.stepper-items",
    "paperclip-client.stepper-requests",
  ],
  needs: ["connect-paperclip"],
  run: async (context) => {
    const seeded = await context.paperclip.seedCannotRunCard().then(
      () => undefined,
      (error: unknown) => String(error),
    );
    if (seeded !== undefined) return { passed: false, code: "NOT_SEEDED", note: seeded };
    const opened = await openInInbox(context, cannotRunPrompt);
    if (!opened.passed) return opened;
    const shown = await waitForText(context, cardWaitMs, (text) =>
      text.includes(screenText.cannotRunTitle.text) && text.includes(screenText.notOneStepper.text)
        ? true
        : undefined,
    );
    if (shown.value !== true) {
      return { passed: false, code: "NO_CANNOT_RUN", note: lastWords(shown.text) };
    }
    return checkParts(context);
  },
};

/** Fails as `CANNOT_RUN_PARTS` when a part is missing or in the wrong place, else reads Decline's box. */
async function checkParts(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  const counted = async (xpath: string) => driver.count(xpath);
  const misplaced: string[] = [];
  if ((await counted(cannotRunParts.reasonsInBody)) === 0) misplaced.push("no reasons in the body");
  if ((await counted(cannotRunParts.reasonsInFoot)) > 0) misplaced.push("the reasons in the foot");
  if ((await counted(cannotRunParts.decline)) === 0) misplaced.push("no Decline in the foot");
  if ((await counted(cannotRunParts.otherControls)) > 0) {
    misplaced.push("another control besides Decline");
  }
  if (misplaced.length > 0) {
    const note = `The card has ${misplaced.join(", ")}. ${lastWords(await driver.pageText())}`;
    return { passed: false, code: "CANNOT_RUN_PARTS", note };
  }
  const [cardBox, declineBox, window] = await Promise.all([
    driver.rect(cannotRunParts.card),
    driver.rect(cannotRunParts.decline),
    driver.windowSize(),
  ]);
  const fault = declineFault(cardBox, declineBox, window);
  if (fault === undefined) return { passed: true };
  return { passed: false, code: "DECLINE_OUT_OF_VIEW", note: fault };
}

/**
 * Why **Decline** isn't in view, or undefined when it is: wholly inside the card and inside the
 * window, whose outer size is the most the page can show.
 */
export function declineFault(card: Rect, decline: Rect, window: WindowSize): string | undefined {
  const boxes = `card ${describe(card)}, Decline ${describe(decline)}, window ${window.width} × ${window.height}`;
  const insideCard =
    decline.x >= card.x &&
    decline.y >= card.y &&
    decline.x + decline.width <= card.x + card.width &&
    decline.y + decline.height <= card.y + card.height;
  if (!insideCard) return `Decline isn't wholly inside the card (${boxes}).`;
  const insideWindow =
    decline.x >= 0 &&
    decline.y >= 0 &&
    decline.x + decline.width <= window.width &&
    decline.y + decline.height <= window.height;
  if (!insideWindow) return `Decline isn't wholly inside the window (${boxes}).`;
  return undefined;
}

function describe({ x, y, width, height }: Rect): string {
  return `${Math.round(width)}×${Math.round(height)} at ${Math.round(x)},${Math.round(y)}`;
}
