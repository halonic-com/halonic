import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "./fake-studio.test-helper.ts";
import { closeWorkspace } from "./steps/close-workspace.ts";
import { demoWorkspace, switcherXpath } from "./steps/demo-workspace.ts";
import {
  activeTabXpath,
  framedPanelXpath,
  frameXpath,
  tabXpath,
  windowTabs,
} from "./steps/window-tabs.ts";
import { clickTestSteps } from "./steps.ts";
import { keys } from "./webdriver.ts";
import { basicsText, buttonLabels, closeSettingsLabel } from "./words.ts";

const { recent, demoFolder, demoTag, openFolderRow, welcomeTitle, welcomeLine } = basicsText;
const demoRow = `${recent.text} Acme ~/Documents/${demoFolder.text} ${demoTag.text}`;
// The workspace menu's heading as the page text reads it: the kit draws menu headings in capitals.
const menuDemoRow = demoRow.replace(recent.text, recent.text.toUpperCase());

function setText(studio: FakeStudio, text: string) {
  const main = studio.windows.get("main");
  if (main !== undefined) main.text = text;
}

/** The demo open in the window, whose switcher opens a workspace menu showing `menu`. */
function studioOnDemo(menu: string): FakeStudio {
  const studio = fakeStudio("Support reply");
  studio.title = "Support reply · Acme · Halonic";
  button(studio, "main", switcherXpath, () => setText(studio, menu));
  button(studio, "main", keys.escape);
  return studio;
}

/** The tabs on the frame: the active tab has the panel's white, the frame under them its blue. */
function drawTabsOnFrame(studio: FakeStudio): void {
  studio.backgrounds.set(activeTabXpath, "rgb(255, 255, 255)");
  studio.backgrounds.set(framedPanelXpath, "rgb(255, 255, 255)");
  studio.backgrounds.set(frameXpath, "rgb(224, 234, 255)");
}

/** A tab strip with one tab, where each window key changes the count as `counts` says. */
function studioWithTabs(counts: { newTab: number; close: number; reopen: number }): FakeStudio {
  const studio = fakeStudio("Home");
  studio.elements.set(tabXpath, 1);
  drawTabsOnFrame(studio);
  const set = (count: number) => () => studio.elements.set(tabXpath, count);
  button(studio, "main", buttonLabels.newTab.text, set(counts.newTab));
  button(studio, "main", keys.escape);
  button(studio, "main", `${keys.control}+w`, set(counts.close));
  button(studio, "main", `${keys.control}+${keys.shift}+t`, set(counts.reopen));
  return studio;
}

verifies("studio-click-test.basics-steps", () => {
  it("come after the phase 1 steps, with Close workspace last", () => {
    // Steps 38 to 41, after the Connections steps (HAL-18868), the Paperclip steps (HAL-18354)
    // with the Messenger's list steps (HAL-20955), quick ask's box (HAL-20826) and its offline
    // states (HAL-21526), the card steps
    // (HAL-19002, HAL-21313, HAL-21370, HAL-21401), the feedback steps (HAL-21363, HAL-21543), the
    // account pins step, 13 (HAL-21348) and the Team step, 14 (HAL-22081); the Settings steps
    // (HAL-18867) come after them.
    expect(clickTestSteps.slice(37, 41).map((step) => step.id)).toEqual([
      "demo-workspace",
      // Getting runs ready… goes once the host has started (HAL-21485).
      "runs-ready",
      "window-tabs",
      "close-workspace",
    ]);
  });

  describe("the demo is the shown workspace", () => {
    // Run 45737719858: the menu's heading reads "RECENT", as drawn.
    it("passes on the window title and a menu with the demo's Demo row, under its capital heading", async () => {
      const studio = studioOnDemo(`${menuDemoRow} ${openFolderRow.text}`);
      await expect(demoWorkspace.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([switcherXpath, keys.escape]);
    });

    it("fails as WRONG_TITLE when the title doesn't name the workspace", async () => {
      const studio = studioOnDemo("");
      studio.title = "Support reply · Halonic";
      await expect(demoWorkspace.run(studio.context)).resolves.toMatchObject({
        code: "WRONG_TITLE",
        note: 'It ran in a 1280 × 800 window. Window title: "Support reply · Halonic".',
      });
    });

    it("fails as MENU_INCOMPLETE, naming what the menu lacks", async () => {
      const studio = studioOnDemo(`${recent.text.toUpperCase()} Acme ${openFolderRow.text}`);
      const outcome = await demoWorkspace.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "MENU_INCOMPLETE" });
      expect(outcome.passed ? "" : outcome.note).toContain(
        `no "${demoFolder.text}", "${demoTag.text}".`,
      );
    });

    // HAL-19005: Connect Paperclip leaves Settings open, and the switcher is behind it.
    it("closes a Settings left open by an earlier step before it uses the switcher", async () => {
      const studio = fakeStudio("Support reply Settings Connections");
      studio.title = "Support reply · Acme · Halonic";
      button(studio, "main", closeSettingsLabel, () => {
        setText(studio, "Support reply");
        button(studio, "main", switcherXpath, () =>
          setText(studio, `${menuDemoRow} ${openFolderRow.text}`),
        );
        button(studio, "main", keys.escape);
      });
      await expect(demoWorkspace.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([closeSettingsLabel, switcherXpath, keys.escape]);
    });

    it("fails as NO_SWITCHER when no workspace switcher shows", async () => {
      const studio = fakeStudio("Support reply");
      studio.title = "Support reply · Acme · Halonic";
      await expect(demoWorkspace.run(studio.context)).resolves.toMatchObject({
        code: "NO_SWITCHER",
      });
    });
  });

  describe("the window tabs", () => {
    it("counts a tab more after New tab, one less after Ctrl W, and it back after Ctrl Shift T", async () => {
      const studio = studioWithTabs({ newTab: 2, close: 1, reopen: 2 });
      await expect(windowTabs.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([
        buttonLabels.newTab.text,
        keys.escape,
        `${keys.control}+w`,
        `${keys.control}+${keys.shift}+t`,
        `${keys.control}+w`,
      ]);
    });

    it("fails as TAB_NOT_CLOSED when Ctrl W leaves the tab", async () => {
      const studio = studioWithTabs({ newTab: 2, close: 2, reopen: 3 });
      await expect(windowTabs.run(studio.context)).resolves.toEqual({
        passed: false,
        code: "TAB_NOT_CLOSED",
        note: "It ran in a 1280 × 800 window. Ctrl W: 2 tabs before, 2 after.",
      });
    });

    it("fails as TAB_NOT_OPENED or TAB_NOT_REOPENED when the count doesn't move", async () => {
      const notOpened = studioWithTabs({ newTab: 1, close: 1, reopen: 1 });
      await expect(windowTabs.run(notOpened.context)).resolves.toMatchObject({
        code: "TAB_NOT_OPENED",
      });
      const notReopened = studioWithTabs({ newTab: 2, close: 1, reopen: 1 });
      await expect(windowTabs.run(notReopened.context)).resolves.toMatchObject({
        code: "TAB_NOT_REOPENED",
      });
    });

    it("fails as NO_TABS without the strip, and NO_NEW_TAB_BUTTON without +", async () => {
      await expect(windowTabs.run(fakeStudio("Home").context)).resolves.toMatchObject({
        code: "NO_TABS",
      });
      const studio = fakeStudio("Home");
      studio.elements.set(tabXpath, 1);
      drawTabsOnFrame(studio);
      await expect(windowTabs.run(studio.context)).resolves.toMatchObject({
        code: "NO_NEW_TAB_BUTTON",
      });
    });

    it("fails as TABS_NOT_ON_FRAME, naming the three fills, when the tabs sit inside the panel", async () => {
      const studio = studioWithTabs({ newTab: 2, close: 1, reopen: 2 });
      // The tabs' ground is the panel's white, as before HAL-21209: the active tab doesn't stand out.
      studio.backgrounds.set(frameXpath, "rgb(255, 255, 255)");
      await expect(windowTabs.run(studio.context)).resolves.toEqual({
        passed: false,
        code: "TABS_NOT_ON_FRAME",
        note: "It ran in a 1280 × 800 window. Active tab rgb(255, 255, 255), framed panel rgb(255, 255, 255), frame under the strip rgb(255, 255, 255).",
      });
      expect(studio.clicks).toEqual([]);
    });

    it("fails as TABS_NOT_ON_FRAME when the active tab hasn't the panel's fill", async () => {
      const studio = studioWithTabs({ newTab: 2, close: 1, reopen: 2 });
      studio.backgrounds.set(activeTabXpath, "rgba(0, 0, 0, 0)");
      await expect(windowTabs.run(studio.context)).resolves.toMatchObject({
        code: "TABS_NOT_ON_FRAME",
      });
    });
  });

  describe("Close workspace", () => {
    function studioToClose(welcome: string): FakeStudio {
      const studio = studioOnDemo("");
      button(studio, "main", buttonLabels.closeWorkspace.text, () => setText(studio, welcome));
      return studio;
    }
    const welcome = `${welcomeTitle.text} ${welcomeLine.text} Open folder ${demoRow} ${buttonLabels.openDemo.text}`;

    it("passes on Welcome with the demo under Recent and Open demo", async () => {
      const studio = studioToClose(welcome);
      await expect(closeWorkspace.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([switcherXpath, buttonLabels.closeWorkspace.text]);
    });

    it("fails as NO_WELCOME, naming what Welcome lacks", async () => {
      const studio = studioToClose(welcome.replace(demoTag.text, ""));
      const outcome = await closeWorkspace.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_WELCOME" });
      expect(outcome.passed ? "" : outcome.note).toContain(`no "${demoTag.text}".`);
    });

    it("fails as NO_CLOSE_WORKSPACE when the menu has no such row", async () => {
      await expect(closeWorkspace.run(studioOnDemo("").context)).resolves.toMatchObject({
        code: "NO_CLOSE_WORKSPACE",
      });
    });
  });
});
