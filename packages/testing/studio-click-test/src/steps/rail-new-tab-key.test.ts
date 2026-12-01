import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { activeOnInbox, inboxAfterActive, inboxOnRail, inboxTabs } from "./rail-new-tab.ts";
import { railNewTabKey } from "./rail-new-tab-key.ts";
import { tabXpath } from "./window-tabs.ts";

const ctrlEnter = `${keys.control}+${keys.enter}`;
const closeTab = `${keys.control}+w`;
const sizes = [
  { width: 1280, height: 800 },
  { width: 800, height: 600 },
];

/**
 * What the fake Studio does on Ctrl Enter: a new tab after the active one, which stays (`beside`),
 * a new tab that becomes the active one (`front`), the Inbox in the active tab, as a plain Enter
 * (`plain`), or nothing at all (`nothing`).
 */
type OnCtrlEnter = "beside" | "front" | "plain" | "nothing";

/**
 * One tab, on Runs, in a Studio whose rail shows Runs and Inbox. `focus` is what the page script
 * answers each time it is run: when the focus is moved to the Inbox, and after the new tab opened.
 */
function studioThat(opens: OnCtrlEnter = "beside", focus = ["ON_INBOX", "ON_INBOX"]): FakeStudio {
  const studio = fakeStudio("Acme");
  const { elements, rootAttributes } = studio;
  elements.set(tabXpath, 1);
  elements.set(inboxOnRail, 1);
  rootAttributes.set("data-tab-id", "tab-1");
  studio.scriptAnswers.push(...focus);
  button(studio, "main", "Runs");
  button(studio, "main", ctrlEnter, () => {
    if (opens === "nothing") return;
    elements.set(inboxTabs, 1);
    if (opens !== "plain") elements.set(tabXpath, 2);
    if (opens === "beside") elements.set(inboxAfterActive, 1);
    if (opens === "front") rootAttributes.set("data-tab-id", "tab-2");
    if (opens === "front" || opens === "plain") elements.set(activeOnInbox, 1);
  });
  // The step closes the new tab: a click on it, then Ctrl W.
  button(studio, "main", inboxTabs);
  button(studio, "main", closeTab, () => {
    elements.set(tabXpath, 1);
    elements.set(inboxTabs, 0);
  });
  return studio;
}

verifies("studio-click-test.rail-new-tab-key-step", () => {
  it("runs right before the agent sandbox step, and names the key's requirements", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("rail-new-tab-key")).toBe(ids.indexOf("sandbox-wsl-setup") - 1);
    expect(railNewTabKey.requirements).toEqual([
      "shell.rail-new-tab-key",
      "kit.rail-button-new-tab-key",
    ]);
  });

  it("passes when Ctrl Enter adds an Inbox tab after the active one and the focus stays", async () => {
    const studio = studioThat();
    await expect(railNewTabKey.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual(["Runs", ctrlEnter, inboxTabs, closeTab]);
    expect(studio.elements.get(tabXpath)).toBe(1);
    expect(studio.resizes).toEqual(sizes);
  });

  it("moves the focus to the rail's Inbox before the keys, and only reads it after them", async () => {
    const studio = studioThat();
    await railNewTabKey.run(studio.context);
    expect(studio.scripts).toEqual([
      [inboxOnRail, true],
      [inboxOnRail, false],
    ]);
    expect(studio.scriptBodies[0]).toContain("if (move) entry.focus();");
    expect(studio.scriptBodies[0]).toContain("document.activeElement");
  });

  it("fails without pressing a key when the focus can't be moved to the Inbox", async () => {
    const studio = studioThat("beside", ["ON BODY"]);
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "INBOX_NOT_FOCUSED",
      note: expect.stringContaining("(ON BODY)"),
    });
    expect(studio.clicks).toEqual(["Runs"]);
    expect(studio.resizes).toEqual(sizes);
  });

  it("fails with the driver's reason when the keys can't be pressed", async () => {
    const studio = studioThat();
    studio.windows.get("main")?.buttons.delete(ctrlEnter);
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "KEYS_REFUSED",
      note: expect.stringContaining(`(no shortcut: ${ctrlEnter})`),
    });
  });

  it("fails when Ctrl Enter opens the Inbox in the active tab, as a plain Enter does", async () => {
    const studio = studioThat("plain");
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "OPENED_IN_ACTIVE_TAB",
      note: expect.stringContaining("as a plain Enter does"),
    });
    // No tab was added, so none is closed.
    expect(studio.clicks).toEqual(["Runs", ctrlEnter]);
  });

  it("fails with the counts when Ctrl Enter adds no tab", async () => {
    const outcome = await railNewTabKey.run(studioThat("nothing").context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "TAB_NOT_OPENED",
      note: expect.stringContaining("Ctrl Enter on Inbox: 1 tabs before, 1 after."),
    });
  });

  it("fails when the new tab becomes the active one, and closes it again", async () => {
    const studio = studioThat("front");
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "ACTIVE_TAB_CHANGED" });
    expect(studio.clicks.slice(-2)).toEqual([inboxTabs, closeTab]);
  });

  it("fails when the focus left the Inbox after the new tab opened, and closes the tab", async () => {
    const studio = studioThat("beside", ["ON_INBOX", "ON H1"]);
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "FOCUS_LEFT_INBOX",
      note: expect.stringContaining("(ON H1)"),
    });
    expect(studio.clicks.slice(-2)).toEqual([inboxTabs, closeTab]);
  });

  it("fails without a key press when a tab stays on the Inbox after the click on Runs", async () => {
    const studio = studioThat();
    studio.elements.set(inboxTabs, 1);
    const outcome = await railNewTabKey.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "INBOX_TAB_OPEN",
      note: expect.stringContaining("a Ctrl Enter would open no second one"),
    });
    expect(studio.clicks).toEqual(["Runs"]);
    expect(studio.scripts).toEqual([]);
  });
});
