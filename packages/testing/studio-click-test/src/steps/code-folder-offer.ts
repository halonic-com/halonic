import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathOrWhyNot, foundWithin, rowContaining, xpathString } from "../screen.ts";
import { acmeCodeFolder } from "./code-folder-open.ts";
import { railEntryNamed } from "./more-follows-rail.ts";
import { inWideWindow } from "./wide-window.ts";

/** Get set up's one row in a code folder without items, the board's wording (HAL-20673, item 7). */
export const offerWords = "Add an agent to this folder";

/** The chat the row opens in Home's content pane: a new chat, named so until its first message. */
export const offerChatBox = `//main//section[@aria-label=${xpathString("New chat")}]//textarea`;

const homeOnRail = railEntryNamed("Home");

/** How long Home's Get set up, and then the chat, may take to show. */
const showWaitMs = 30_000;

/**
 * The step for Get set up's offer in a code folder (HAL-22574; HAL-20673 rail flows, line 18).
 * It runs right after `code-folder-open`, on the code folder without items that step leaves open:
 * on Home, Get set up shows "Add an agent to this folder", and opening it opens a new chat in
 * Home's content pane whose box holds those words, unsent.
 */
export const codeFolderOffer: Step = {
  id: "code-folder-offer",
  title: "Home's Get set up offers Add an agent to this folder in a code folder without items",
  requirements: ["first-run.code-folder-offer", "shell.home-open-chat"],
  run: (context) => inWideWindow(context, () => offersAgent(context)),
};

async function offersAgent(context: StepContext): Promise<StepOutcome> {
  const home = await clickXPathOrWhyNot(context, homeOnRail, 10_000);
  if (home !== undefined) return { passed: false, code: "NO_HOME_IN_RAIL", note: home };
  const offered = await clickXPathOrWhyNot(context, rowContaining(offerWords), showWaitMs);
  if (offered !== undefined) {
    const note = `With ${acmeCodeFolder} open, Home's Get set up shows no ${offerWords}: ${offered}`;
    return { passed: false, code: "NO_OFFER", note };
  }
  if (!(await foundWithin(context, offerChatBox, showWaitMs))) {
    const note = `${offerWords} opened no new chat in Home's content pane.`;
    return { passed: false, code: "NO_CHAT", note };
  }
  const text = await context.driver.runAsync(boxTextScript, [offerChatBox]).catch(String);
  if (text === offerWords) return { passed: true };
  const note = `The new chat's box holds ${JSON.stringify(text)}, not ${JSON.stringify(offerWords)}.`;
  return { passed: false, code: "BOX_NOT_FILLED", note };
}

/** Reads the text in the box the XPath finds; the text is a property, not an attribute. */
const boxTextScript = `
const [boxXpath, done] = arguments;
const found = document.evaluate(boxXpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
done(found.singleNodeValue === null ? null : found.singleNodeValue.value);
`;
