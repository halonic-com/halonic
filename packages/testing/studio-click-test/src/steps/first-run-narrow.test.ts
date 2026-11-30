import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { keys } from "../webdriver.ts";
import { basicsText, buttonLabels, screenText } from "../words.ts";
import { firstRunNarrow } from "./first-run-narrow.ts";
import { openDialog } from "./open-demo.ts";

const { runFirstWorkflow, somethingWrong, setUpLater, checkThisComputer } = screenText;
const welcomeText = `${basicsText.welcomeTitle.text} ${buttonLabels.openDemo.text}`;
/** How the phone-wide window starts a failing note. */
const phone = "It ran in a 390 × 800 window.";

/**
 * Welcome, where Open demo opens the demo on `title`; there Run your first workflow shows the bar
 * with `ways`, Something wrong? opens Check this computer, which Escape closes, and Set up later
 * takes the bar away.
 */
function welcome(
  title = "Support reply · Acme demo · Halonic",
  ways = "Something wrong? Set up later",
) {
  const studio = fakeStudio(welcomeText);
  studio.scriptAnswers.push("reset");
  const main = studio.windows.get("main");
  const show = (text: string) => {
    if (main !== undefined) main.text = text;
  };
  button(studio, "main", buttonLabels.openDemo.text, () => {
    studio.title = title;
    show(`Your first run ${runFirstWorkflow.text}`);
  });
  button(studio, "main", runFirstWorkflow.text, () => show(`1 Demo 2 Model ${ways}`));
  button(studio, "main", somethingWrong.text, () => {
    show(`${checkThisComputer.text} Engine`);
    studio.elements.set(openDialog, 1);
  });
  button(studio, "main", keys.escape, () => {
    studio.elements.set(openDialog, 0);
    show(`1 Demo 2 Model ${ways}`);
  });
  button(studio, "main", setUpLater.text, () => show("Support reply"));
  return studio;
}

verifies("studio-click-test.first-run-narrow-step", () => {
  it("passes when the demo opens on Support reply and Something wrong? opens the check", async () => {
    const studio = welcome();
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.scriptBodies[0]).toContain('removeItem("halonic.first-run.state")');
    expect(studio.clicks).toEqual([
      buttonLabels.openDemo.text,
      runFirstWorkflow.text,
      somethingWrong.text,
      keys.escape,
      setUpLater.text,
    ]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
      { width: 390, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as DEMO_NOT_ON_SUPPORT_REPLY when Open demo lands on Home", async () => {
    const studio = welcome("Home · Acme demo · Halonic");
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "DEMO_NOT_ON_SUPPORT_REPLY",
      note: `${phone} Open demo showed "Home · Acme demo · Halonic", not Support reply's page.`,
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails as NO_WAY_OUT, naming what's missing, when the bar has no Set up later", async () => {
    const studio = welcome(undefined, somethingWrong.text);
    const outcome = await firstRunNarrow.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_WAY_OUT" });
    expect(outcome.passed ? "" : outcome.note).toContain(`no "${setUpLater.text}"`);
  });

  it("waits for the window's title to name Support reply's page", async () => {
    const studio = welcome();
    const titles = ["Home · Acme demo · Halonic", "Home · Acme demo · Halonic"];
    studio.context.driver.title = async () => titles.shift() ?? studio.title;
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({ passed: true });
    expect(titles).toEqual([]);
  });

  it("fails as NO_GUIDE_CARD when Support reply's page has no Run your first workflow", async () => {
    const studio = welcome();
    studio.windows.get("main")?.buttons.delete(runFirstWorkflow.text);
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "NO_GUIDE_CARD",
      note: `${phone} No ${runFirstWorkflow.text} on Support reply's page.`,
    });
  });

  it("fails as NO_WAY_OUT when the bar's Something wrong? or Set up later can't be clicked", async () => {
    for (const way of [somethingWrong.text, setUpLater.text]) {
      const studio = welcome();
      studio.windows.get("main")?.buttons.delete(way);
      await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({
        passed: false,
        code: "NO_WAY_OUT",
        note: `${phone} ${way} can't be clicked.`,
      });
    }
  });

  it("fails as NO_CHECK_COMPUTER when Something wrong? opens no dialog", async () => {
    const studio = welcome();
    button(studio, "main", somethingWrong.text);
    await expect(firstRunNarrow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHECK_COMPUTER",
    });
  });

  it("fails as NO_CHECK_COMPUTER when its words show with no open dialog", async () => {
    const studio = welcome();
    button(studio, "main", somethingWrong.text, () => {
      const main = studio.windows.get("main");
      if (main !== undefined) main.text = `${checkThisComputer.text} Engine`;
    });
    await expect(firstRunNarrow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHECK_COMPUTER",
    });
  });

  it("fails as NO_CHECK_COMPUTER when the dialog that opens isn't Check this computer", async () => {
    const studio = welcome();
    button(studio, "main", somethingWrong.text, () => studio.elements.set(openDialog, 1));
    await expect(firstRunNarrow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHECK_COMPUTER",
    });
  });

  it("fails as WINDOW_NOT_RESTORED when a passed step can't give the window its size back", async () => {
    const studio = welcome();
    const setSize = studio.context.driver.setWindowSize;
    let phoneSized = false;
    studio.context.driver.setWindowSize = async (size) => {
      if (phoneSized) throw new Error("no such window");
      phoneSized = size.width === 390;
      return setSize(size);
    };
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "WINDOW_NOT_RESTORED",
      note: "The window kept 390 × 800 (no such window).",
    });
  });

  it("fails as BAR_STAYED when Set up later leaves the bar showing", async () => {
    const studio = welcome();
    button(studio, "main", setUpLater.text);
    await expect(firstRunNarrow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "BAR_STAYED",
    });
  });

  it("fails as FIRST_RUN_NOT_RESET when the page can't clear the first run's state", async () => {
    const studio = welcome();
    studio.scriptAnswers.splice(0, 1, "SecurityError");
    await expect(firstRunNarrow.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "FIRST_RUN_NOT_RESET",
      note: "The page said: SecurityError.",
    });
    expect(studio.clicks).toEqual([]);
  });

  it("fails as NO_PHONE_WINDOW, giving the size back, when the window stays wide", async () => {
    const studio = welcome();
    const setSize = studio.context.driver.setWindowSize;
    studio.context.driver.setWindowSize = async (size) =>
      setSize(size.width < 600 ? { ...size, width: 700 } : size);
    await expect(firstRunNarrow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_PHONE_WINDOW",
    });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });
});
