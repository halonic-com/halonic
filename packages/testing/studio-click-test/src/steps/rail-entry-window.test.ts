import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { WebDriverError } from "../webdriver.ts";
import { railNav } from "./rail-current.ts";
import { inboxOnRail, openInNewWindowItem, railEntryWindow } from "./rail-entry-window.ts";

const inboxFrame = "Halonic Inbox.exe";
const rightClick = `Right-click ${inboxOnRail}`;
const openItem = "Open in new window";

/**
 * What the fake Studio does when "Open in new window" is picked: open Inbox's window once, then
 * bring it forward (`once`), open a second window each time (`twice`), or nothing (`nothing`).
 */
type OnPick = "once" | "twice" | "nothing";

/**
 * A Studio on Acme whose rail shows Inbox, with a menu on it, and Inbox's window as `opens` says.
 * As in the app, the shell keeps Inbox's window until its frame closes: WebDriver's close only ends
 * the page, and a pick then brings forward a window WebDriver no longer lists (studio-preview run
 * 46762899275). With `inboxOpen`, an earlier step left that window open.
 */
function studioThat(
  opens: OnPick = "once",
  title = "Inbox · Acme · Halonic Inbox",
  inboxOpen = false,
): FakeStudio {
  const studio = fakeStudio("Acme");
  let shellHasInbox = inboxOpen;
  if (inboxOpen) studio.windows.set("inbox", { text: "Inbox", buttons: new Map() });
  studio.onCloseTopLevel.set(inboxFrame, () => {
    shellHasInbox = false;
    studio.windows.delete("inbox");
    studio.windows.delete("inbox-2");
  });
  studio.elements.set(inboxOnRail, 1);
  // As in the app, the rail entry's menu opens on a right-click only: a click opens the entry's
  // page, which takes the focus, so a Shift F10 after it reaches no rail entry (HAL-22695).
  button(studio, "main", rightClick, () => studio.elements.set(openInNewWindowItem, 1));
  let picks = 0;
  button(studio, "main", openItem, () => {
    picks += 1;
    if (opens === "nothing") return;
    const second = opens === "twice" && picks > 1;
    if (shellHasInbox && !second) return;
    shellHasInbox = true;
    studio.windows.set(second ? "inbox-2" : "inbox", { text: "Inbox", buttons: new Map() });
    studio.title = title;
  });
  return studio;
}

verifies("studio-click-test.rail-entry-window-step", () => {
  it("runs right after the agent sandbox step and right before the tablet rail step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    const at = ids.indexOf("rail-entry-window");
    expect(ids.slice(at - 1, at + 2)).toEqual([
      "sandbox-wsl-setup",
      "rail-entry-window",
      "rail-tablet",
    ]);
  });

  it("passes when the menu opens one Inbox window, twice picked, and closes it again", async () => {
    const studio = studioThat();

    await expect(railEntryWindow.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([rightClick, openItem, rightClick, openItem]);
    expect([...studio.windows.keys()]).toEqual(["main"]);
    expect(studio.current).toBe("main");
  });

  it("right-clicks the rail in a 1280 × 800 window and gives the window its size back", async () => {
    // In the 800 px window an earlier step leaves, the narrow rail shows names under the icons,
    // and the right-click landed on Code (studio-preview run 46789585220).
    const studio = studioThat();

    await railEntryWindow.run(studio.context);

    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("lets a window switch that gets no answer end the step, naming the call", async () => {
    // Each such call waits 120 s, so reading it as a closed window cost that on every poll.
    const studio = studioThat();
    const driver = studio.context.driver;
    const context: StepContext = {
      ...studio.context,
      driver: {
        ...driver,
        switchToWindow: async (handle) => {
          if (handle === "inbox") {
            throw new WebDriverError("no answer", "POST /window: no answer within 120 s");
          }
          await driver.switchToWindow(handle);
        },
      },
    };

    await expect(railEntryWindow.run(context)).rejects.toThrow(
      "no answer: POST /window: no answer within 120 s",
    );
  });

  it("lets a pick of the menu item that gets no answer end the step, naming the call", async () => {
    // The pick landed and hung the app: retried on each read, it took 30 minutes and ended as
    // NO_MENU (studio-preview run 46801571233).
    const studio = studioThat();
    const driver = studio.context.driver;
    const context: StepContext = {
      ...studio.context,
      driver: {
        ...driver,
        click: async (xpath) => {
          if (xpath === openInNewWindowItem) {
            throw new WebDriverError("no answer", "POST /element/click: no answer within 120 s");
          }
          await driver.click(xpath);
        },
      },
    };

    await expect(railEntryWindow.run(context)).rejects.toThrow(
      "no answer: POST /element/click: no answer within 120 s",
    );
  });

  it("closes an Inbox window an earlier step left open before it counts the windows", async () => {
    // The Start menu shortcut steps leave Inbox's window open (studio-preview run 46752383805).
    // It closes through its frame: WebDriver's close ended only the page, the shell kept the
    // window, and the pick brought it forward unseen (studio-preview run 46762899275).
    const studio = studioThat("once", undefined, true);

    await expect(railEntryWindow.run(studio.context)).resolves.toEqual({ passed: true });
    expect([...studio.windows.keys()]).toEqual(["main"]);
    expect(studio.topLevel.get(inboxFrame)).toBe(0);
  });

  it("fails when picking the item again opens a second window", async () => {
    const studio = studioThat("twice");

    const outcome = await railEntryWindow.run(studio.context);

    expect(outcome).toMatchObject({
      passed: false,
      code: "SECOND_WINDOW",
      note: "It ran in a 1280 × 800 window. 1 windows before, 3 after opening Inbox twice.",
    });
    expect(studio.windows.has("inbox")).toBe(false);
  });

  it("fails when the window has another title, or shows the rail", async () => {
    const titled = await railEntryWindow.run(studioThat("once", "Halonic").context);
    expect(titled).toMatchObject({ passed: false, code: "WRONG_TITLE" });

    const withRail = studioThat();
    withRail.elements.set(railNav, 1);
    const outcome = await railEntryWindow.run(withRail.context);
    expect(outcome).toMatchObject({ passed: false, code: "RAIL_SHOWN" });
  });

  it("fails when no window opens, or Inbox has no menu", async () => {
    const outcome = await railEntryWindow.run(studioThat("nothing").context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_WINDOW" });

    // The page only logs a refused open_app_window, so the note passes that on (HAL-22695).
    const refusing = studioThat("nothing");
    refusing.scriptAnswers.push("watching", "The inbox window didn't open: failed");
    await expect(railEntryWindow.run(refusing.context)).resolves.toMatchObject({
      code: "NO_WINDOW",
      note: "It ran in a 1280 × 800 window. No Inbox window opened from the menu. Open windows: main. The page logged: The inbox window didn't open: failed.",
    });

    // A window that closes while the labels are read, and a log that can't be read, still give
    // NO_WINDOW, not STEP_ERROR, and the note says the log couldn't be read (HAL-22695).
    const vanishing = studioThat("nothing");
    const driver = vanishing.context.driver;
    const context: StepContext = {
      ...vanishing.context,
      driver: {
        ...driver,
        windowHandles: async () => [...(await driver.windowHandles()), "gone"],
        switchToWindow: async (handle) => {
          if (handle === "gone") throw new Error("no such window");
          await driver.switchToWindow(handle);
        },
        runAsync: async (script, args) => {
          if (script.includes("__clickTestErrors ?? []")) throw new Error("javascript error");
          return driver.runAsync(script, args);
        },
      },
    };
    await expect(railEntryWindow.run(context)).resolves.toMatchObject({
      code: "NO_WINDOW",
      note: "It ran in a 1280 × 800 window. No Inbox window opened from the menu. Open windows: main, ?. The page's log couldn't be read: javascript error.",
    });

    const noMenu = studioThat();
    noMenu.windows.get("main")?.buttons.delete(openItem);
    const refused = await railEntryWindow.run(noMenu.context);
    expect(refused).toMatchObject({ passed: false, code: "NO_MENU" });
    expect([...noMenu.windows.keys()]).toEqual(["main"]);
  });
});
