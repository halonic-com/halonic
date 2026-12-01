import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { firstRunWonParts, firstRunWonText } from "./first-run-won.ts";
import { firstRunWonNarrow, underList } from "./first-run-won-narrow.ts";
import { answerParts } from "./wait-card.ts";

const { sample, continue: continueWord, openInbox, youDidIt, empty, needsYou } = firstRunWonText;
const welcomeText = `${basicsText.welcomeTitle.text} ${buttonLabels.openDemo.text}`;

/**
 * The fake's buttons go by the first name in an XPath: the wait card's Approve by the card's
 * title, "You did it"'s Close by its title, Run again by the empty line, and the run page's way to
 * the Inbox by Review in Inbox.
 */
const approveName = screenText.waitTitle.text;
const closeName = youDidIt.text;
const runAgainName = empty.text;
const reviewName = firstRunWonText.reviewInInbox.text;

/** How the fake's Run again run goes, each as it should by default. */
interface Walk {
  /** Where Close leaves Run again: under the list, only in the hidden item pane, or a row waits. */
  readonly afterClose?: "list" | "pane" | "row";
  /** Whether Review in Inbox opens Run again's card. */
  readonly cardOpens?: boolean;
  /** Whether the card's Approve stays once pressed. */
  readonly approveStays?: boolean;
}

/**
 * Welcome, from which the first run wins and closes to the list with Run again under it; Run
 * again's run waits, and Review in Inbox opens its card, whose Approve goes once pressed. `walk`
 * says what goes otherwise.
 */
function welcome({ afterClose = "list", cardOpens = true, approveStays = false }: Walk = {}) {
  const studio = fakeStudio(welcomeText);
  // Run again counts only clicked under the list.
  studio.shownWithin.set(runAgainName, "//*[@data-pane='list']");
  studio.scriptAnswers.push("reset");
  const main = studio.windows.get("main");
  const show = (text: string) => {
    if (main !== undefined) main.text = text;
  };
  let ranAgain = false;
  button(studio, "main", buttonLabels.openDemo.text, () => {
    studio.title = "Support reply · Acme demo · Halonic";
    show(screenText.runFirstWorkflow.text);
  });
  button(studio, "main", screenText.runFirstWorkflow.text, () => show(sample.text));
  button(studio, "main", sample.text);
  button(studio, "main", continueWord.text, () => show(openInbox.text));
  button(studio, "main", openInbox.text, () => {
    studio.elements.set(answerParts.first, 1);
    show(screenText.waitTitle.text);
  });
  button(studio, "main", approveName, () => {
    if (ranAgain) {
      if (!approveStays) studio.elements.set(answerParts.first, 0);
      return;
    }
    studio.elements.set(answerParts.first, 0);
    studio.elements.set(firstRunWonParts.youDidIt, 1);
    show(youDidIt.text);
  });
  button(studio, "main", closeName, () => {
    studio.focused = { tag: "H2", text: needsYou.text, codeFocused: true, boxShadow: "none" };
    const shown = {
      list: underList.runAgain,
      pane: firstRunWonParts.runAgain,
      row: underList.othersWaiting,
    };
    studio.elements.set(shown[afterClose], 1);
    show(`${needsYou.text} ${empty.text}`);
  });
  button(studio, "main", runAgainName, () => {
    ranAgain = true;
    studio.title = "Run 01jd8q · Acme demo · Halonic";
    studio.elements.set(firstRunWonParts.runWaits, 1);
  });
  button(studio, "main", reviewName, () => {
    if (cardOpens) studio.elements.set(answerParts.first, 1);
  });
  return studio;
}

verifies("studio-click-test.first-run-won-narrow-step", () => {
  it("passes in a phone-wide window once Run again's card is answered", async () => {
    const studio = welcome();
    await expect(firstRunWonNarrow.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.scriptBodies[0]).toContain('removeItem("halonic.first-run.state")');
    expect(studio.clicks).toEqual([
      buttonLabels.openDemo.text,
      screenText.runFirstWorkflow.text,
      sample.text,
      continueWord.text,
      openInbox.text,
      approveName,
      closeName,
      runAgainName,
      reviewName,
      approveName,
    ]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
      { width: 390, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as RUN_AGAIN_WAITS when Run again's card keeps its Approve", async () => {
    const studio = welcome({ approveStays: true });
    const outcome = await firstRunWonNarrow.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "RUN_AGAIN_WAITS" });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails as RUN_AGAIN_WAITS when Run again's card never shows its Approve", async () => {
    const studio = welcome({ cardOpens: false });
    const outcome = await firstRunWonNarrow.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "RUN_AGAIN_WAITS" });
    expect(outcome).toMatchObject({ note: expect.stringContaining("can't be approved") });
  });

  it("fails as NO_RUN_AGAIN when Run again shows only in the hidden item pane", async () => {
    const studio = welcome({ afterClose: "pane" });
    const outcome = await firstRunWonNarrow.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_RUN_AGAIN" });
    expect(studio.clicks).not.toContain(runAgainName);
  });

  it("fails as OTHERS_WAITING when a row still waits in the list", async () => {
    const studio = welcome({ afterClose: "row" });
    const outcome = await firstRunWonNarrow.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "OTHERS_WAITING" });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("needs Disconnect, so no Paperclip card waits when it closes You did it", () => {
    expect(firstRunWonNarrow.needs).toEqual(["disconnect"]);
  });
});
