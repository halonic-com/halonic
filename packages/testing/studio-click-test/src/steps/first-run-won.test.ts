import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { firstRunWon, firstRunWonParts, firstRunWonText } from "./first-run-won.ts";
import { answerParts } from "./wait-card.ts";

const { sample, continue: continueWord, openInbox, youDidIt, empty, needsYou } = firstRunWonText;
const welcomeText = `${basicsText.welcomeTitle.text} ${buttonLabels.openDemo.text}`;
const repo = new URL("../../../../../", import.meta.url);

/**
 * The fake's buttons go by the first name in an XPath: the wait card's Approve by the card's
 * title, "You did it"'s Close by its title, and the pane's Run again by the empty line.
 */
const approveName = screenText.waitTitle.text;
const closeName = youDidIt.text;
const runAgainName = empty.text;

/**
 * Welcome, from which the demo's first run starts on Sample answers and waits, Approve shows "You
 * did it", and its Close puts focus on `focusText`, or leaves it on the page body for `null`, and
 * shows `pane`: Run again, the request form or nothing. Run again opens a run's page that waits.
 */
function welcome(
  // The kit draws the heading in capitals, as the installed app's focused text reads.
  focusText: string | null = needsYou.text.toUpperCase(),
  pane: "run-again" | "form" | "none" = "run-again",
) {
  const studio = fakeStudio(welcomeText);
  studio.scriptAnswers.push("reset");
  const main = studio.windows.get("main");
  const show = (text: string) => {
    if (main !== undefined) main.text = text;
  };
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
    studio.elements.set(firstRunWonParts.youDidIt, 1);
    show(youDidIt.text);
  });
  button(studio, "main", closeName, () => {
    if (focusText !== null) {
      studio.focused = { tag: "H2", text: focusText, codeFocused: true, boxShadow: "none" };
    }
    if (pane === "run-again") studio.elements.set(firstRunWonParts.runAgain, 1);
    if (pane === "form") studio.elements.set(firstRunWonParts.requestForm, 1);
    show(`${needsYou.text} ${empty.text}`);
  });
  button(studio, "main", runAgainName, () => {
    studio.title = "Run 01jd8q · Acme demo · Halonic";
    studio.elements.set(firstRunWonParts.runWaits, 1);
  });
  return studio;
}

verifies("studio-click-test.first-run-won-step", () => {
  it("passes when Close puts focus on Needs you and Run again opens a run's page", async () => {
    const studio = welcome();
    await expect(firstRunWon.run(studio.context)).resolves.toEqual({ passed: true });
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
    ]);
  });

  it("fails as FOCUS_LOST when Close leaves focus elsewhere", async () => {
    const studio = welcome("Approvals and questions");
    await expect(firstRunWon.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "FOCUS_LOST",
      note: 'It ran in a 1280 × 800 window. Close left focus on H2 "Approvals and questions", not the Needs you heading.',
    });
  });

  it("fails as FOCUS_LOST, naming the page body, when Close leaves focus on it", async () => {
    const outcome = await firstRunWon.run(welcome(null).context);
    expect(outcome).toMatchObject({ passed: false, code: "FOCUS_LOST" });
    expect(outcome.note).toContain("Close left focus on the page body, not the Needs you heading.");
  });

  it("fails as OTHERS_WAITING when items still wait, so the pane shows the request form", async () => {
    const outcome = await firstRunWon.run(welcome(undefined, "form").context);
    expect(outcome).toMatchObject({ passed: false, code: "OTHERS_WAITING" });
  });

  it("fails as NO_RUN_AGAIN when the pane shows neither Run again nor the form", async () => {
    const outcome = await firstRunWon.run(welcome(undefined, "none").context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_RUN_AGAIN" });
  });

  it("fails as NO_RUN_PAGE when Run again opens no run's page", async () => {
    const studio = welcome();
    button(studio, "main", runAgainName);
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_RUN_PAGE" });
  });

  it("fails as NO_RUN_WAIT when Run again's run never waits", async () => {
    const studio = welcome();
    button(studio, "main", runAgainName, () => {
      studio.title = "Run 01jd8q · Acme demo · Halonic";
    });
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_RUN_WAIT" });
  });

  it("fails as NO_YOU_DID_IT when Approve shows no You did it", async () => {
    const studio = welcome();
    button(studio, "main", approveName);
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_YOU_DID_IT" });
  });

  it.each([screenText.runFirstWorkflow.text, sample.text, continueWord.text])(
    "fails as FIRST_RUN_NOT_STARTED when %s doesn't show",
    async (missing) => {
      const studio = welcome();
      studio.windows.get("main")?.buttons.delete(missing);
      const outcome = await firstRunWon.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "FIRST_RUN_NOT_STARTED" });
    },
  );

  it("opens the run's card from its row when Open Inbox leaves it closed", async () => {
    const studio = welcome();
    const main = studio.windows.get("main");
    const approve = main?.buttons.get(approveName);
    // Until its row is clicked, the card's title is only the row's: Approve doesn't show.
    button(studio, "main", openInbox.text, () => {
      if (main !== undefined) main.text = screenText.waitTitle.text;
    });
    button(studio, "main", approveName, () => {
      studio.elements.set(answerParts.first, 1);
      if (approve !== undefined) button(studio, "main", approveName, approve);
    });
    await expect(firstRunWon.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks.filter((name) => name === approveName)).toHaveLength(2);
  });

  it("waits out the card's 1 s guard before Approve, which drops an earlier click", async () => {
    const studio = welcome();
    const main = studio.windows.get("main");
    const approve = main?.buttons.get(approveName);
    // The fake's clock moves only on the step's sleeps, as the guard counts from the card showing.
    let clock = 0;
    let shownAt = 0;
    const sleep = async (ms: number) => {
      clock += ms;
    };
    button(studio, "main", openInbox.text, () => {
      shownAt = clock;
      studio.elements.set(answerParts.first, 1);
      if (main !== undefined) main.text = screenText.waitTitle.text;
    });
    button(studio, "main", approveName, () => {
      if (clock - shownAt >= 1_000) approve?.();
    });
    await expect(firstRunWon.run({ ...studio.context, sleep })).resolves.toEqual({ passed: true });
  });

  it("fails as NO_WAIT_ANSWERS when the run's card has no Approve", async () => {
    const studio = welcome();
    studio.windows.get("main")?.buttons.delete(approveName);
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_WAIT_ANSWERS" });
  });

  it("fails as NO_CLOSE when You did it has no Close", async () => {
    const studio = welcome();
    studio.windows.get("main")?.buttons.delete(closeName);
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_CLOSE" });
  });

  it("fails as NO_OPEN_INBOX when the run never offers Open Inbox", async () => {
    const studio = welcome();
    studio.windows.get("main")?.buttons.delete(openInbox.text);
    const outcome = await firstRunWon.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_OPEN_INBOX" });
  });

  // Run 46575729318 failed as FIRST_RUN_NOT_STARTED: a click by the title found no button.
  it("picks Sample answers by its radio, as Pick a model's options have no button", async () => {
    expect(firstRunWonParts.sample).toBe(
      `//label[.//*[normalize-space()='${sample.text}']]//input[@type='radio']`,
    );
    const options = "packages/studio/features/first-run/src/ui/pick-model-options.tsx";
    const source = await readFile(new URL(options, repo), "utf8");
    expect(source).toMatch(/<label[^>]*>\s*<input\s+type="radio"/);
  });

  // Inbox-only runs pick the card steps, whose Paperclip cards would still wait at Close.
  it("needs Disconnect, so no Paperclip card waits when it closes You did it", () => {
    expect(firstRunWon.needs).toEqual(["disconnect"]);
  });

  describe("firstRunWonText", () => {
    it.each(Object.values(firstRunWonText))("$text is still in $file", async ({ text, file }) => {
      const source = await readFile(new URL(file, repo), "utf8");
      expect(source).toContain(text);
    });

    // The pane's line is the Inbox's own empty line, word for word (first-run-flow 6).
    it("has the Inbox's empty line as the pane after You did it says it", async () => {
      const inbox = "packages/studio/features/inbox/src/ui/nothing-open.tsx";
      const source = await readFile(new URL(inbox, repo), "utf8");
      expect(source).toContain(empty.text);
    });
  });
});
