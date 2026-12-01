import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import {
  activeOnInbox,
  inboxAfterActive,
  inboxOnRail,
  inboxTabs,
  railNewTab,
} from "./rail-new-tab.ts";
import { tabXpath } from "./window-tabs.ts";

const ctrlClick = `Ctrl-click ${inboxOnRail}`;
const closeTab = `${keys.control}+w`;
const sizes = [
  { width: 1280, height: 800 },
  { width: 800, height: 600 },
];

/**
 * What the fake Studio does on a Ctrl-click on the rail's Inbox: a new tab after the active one,
 * which stays (`beside`), a new tab that becomes the active one (`front`), a new tab before the
 * active one (`before`), a new tab on another page than the Inbox (`elsewhere`), the Inbox in the
 * active tab, as a plain click (`plain`), or nothing at all (`nothing`).
 */
type OnCtrlClick = "beside" | "front" | "before" | "elsewhere" | "plain" | "nothing";

/** One tab, on Runs, in a Studio whose rail shows Runs and Inbox. */
function studioThat(opens: OnCtrlClick = "beside"): FakeStudio {
  const studio = fakeStudio("Acme");
  const { elements, rootAttributes } = studio;
  elements.set(tabXpath, 1);
  elements.set(inboxOnRail, 1);
  // The fake reads every attribute from one map: this is the active tab's id.
  rootAttributes.set("data-tab-id", "tab-1");
  button(studio, "main", "Runs");
  button(studio, "main", ctrlClick, () => {
    if (opens === "nothing") return;
    if (opens === "elsewhere") {
      elements.set(tabXpath, 2);
      return;
    }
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

verifies("studio-click-test.rail-new-tab-step", () => {
  it("runs right after the More page step and right before the rail front step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    const at = ids.indexOf("rail-new-tab");
    expect(ids.slice(at - 1, at + 2)).toEqual(["more-follows-rail", "rail-new-tab", "rail-front"]);
  });

  it("passes when the Ctrl-click adds an Inbox tab after the active one, and closes it again", async () => {
    const studio = studioThat();
    await expect(railNewTab.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual(["Runs", ctrlClick, inboxTabs, closeTab]);
    expect(studio.elements.get(tabXpath)).toBe(1);
    expect(studio.resizes).toEqual(sizes);
  });

  it("reads an Inbox tab that needs the person as an Inbox tab too, on the rail only", () => {
    expect(inboxAfterActive).toContain("starts-with(@aria-label, 'Inbox, ')");
    expect(inboxAfterActive).toContain("[@aria-selected='true']/following-sibling::");
    expect(inboxOnRail.startsWith("//nav[@aria-label='Apps']")).toBe(true);
  });

  it("fails when the Ctrl-click opens the Inbox in the active tab, as a plain click does", async () => {
    const studio = studioThat("plain");
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "OPENED_IN_ACTIVE_TAB" });
    // No tab was added, so none is closed.
    expect(studio.clicks).toEqual(["Runs", ctrlClick]);
  });

  it("fails when the new tab becomes the active one, and closes it again", async () => {
    const studio = studioThat("front");
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "ACTIVE_TAB_CHANGED" });
    expect(studio.clicks.slice(-2)).toEqual([inboxTabs, closeTab]);
  });

  it("fails when the new tab opens before the active one, and closes it again", async () => {
    const studio = studioThat("before");
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "INBOX_TAB_NOT_NEXT" });
    expect(studio.clicks.slice(-2)).toEqual([inboxTabs, closeTab]);
  });

  it("fails when the new tab isn't on the Inbox, and clicks no tab to close it", async () => {
    const studio = studioThat("elsewhere");
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "INBOX_TAB_NOT_NEXT" });
    // No tab is on the Inbox, so the step has none to click and close.
    expect(studio.clicks).toEqual(["Runs", ctrlClick]);
  });

  it("fails with the counts when the Ctrl-click adds no tab", async () => {
    const outcome = await railNewTab.run(studioThat("nothing").context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "TAB_NOT_OPENED",
      note: expect.stringContaining("1 tabs before, 1 after."),
    });
  });

  it("fails with the driver's reason when the Ctrl-click can't be made", async () => {
    const studio = studioThat();
    studio.windows.get("main")?.buttons.delete(ctrlClick);
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({
      passed: false,
      code: "CTRL_CLICK_REFUSED",
      note: expect.stringContaining(`(no such element: ${ctrlClick})`),
    });
    expect(studio.resizes).toEqual(sizes);
  });

  it("fails without a Ctrl-click when a tab stays on the Inbox after the click on Runs", async () => {
    const studio = studioThat();
    studio.elements.set(inboxTabs, 1);
    const outcome = await railNewTab.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "INBOX_TAB_OPEN" });
    expect(studio.clicks).toEqual(["Runs"]);
  });

  it("fails when the rail shows no Runs or no Inbox", async () => {
    const noRuns = studioThat();
    noRuns.windows.get("main")?.buttons.delete("Runs");
    await expect(railNewTab.run(noRuns.context)).resolves.toMatchObject({
      code: "NO_RUNS_IN_RAIL",
    });
    const noInbox = studioThat();
    noInbox.elements.set(inboxOnRail, 0);
    await expect(railNewTab.run(noInbox.context)).resolves.toMatchObject({
      code: "NO_INBOX_IN_RAIL",
    });
    expect(noInbox.clicks).toEqual(["Runs"]);
  });

  it("fails when the strip shows no active tab", async () => {
    const studio = studioThat();
    studio.rootAttributes.delete("data-tab-id");
    await expect(railNewTab.run(studio.context)).resolves.toMatchObject({ code: "NO_TABS" });
    expect(studio.clicks).toEqual(["Runs"]);
  });
});
