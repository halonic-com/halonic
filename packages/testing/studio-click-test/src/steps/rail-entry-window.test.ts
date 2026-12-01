import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { railNav } from "./rail-current.ts";
import { inboxOnRail, openInNewWindowItem, railEntryWindow } from "./rail-entry-window.ts";

const shiftF10 = `${keys.shift}+${keys.f10}`;
const openItem = "Open in new window";

/**
 * What the fake Studio does when "Open in new window" is picked: open Inbox's window once, then
 * bring it forward (`once`), open a second window each time (`twice`), or nothing (`nothing`).
 */
type OnPick = "once" | "twice" | "nothing";

/** A Studio on Acme whose rail shows Inbox, with a menu on it, and Inbox's window as `opens` says. */
function studioThat(opens: OnPick = "once", title = "Inbox · Acme · Halonic Inbox"): FakeStudio {
  const studio = fakeStudio("Acme");
  studio.elements.set(inboxOnRail, 1);
  button(studio, "main", inboxOnRail);
  button(studio, "main", shiftF10, () => studio.elements.set(openInNewWindowItem, 1));
  let picks = 0;
  button(studio, "main", openItem, () => {
    picks += 1;
    if (opens === "nothing") return;
    const name = opens === "twice" && picks > 1 ? "inbox-2" : "inbox";
    studio.windows.set(name, { text: "Inbox", buttons: new Map() });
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
    expect(studio.clicks).toEqual([
      inboxOnRail,
      shiftF10,
      openItem,
      inboxOnRail,
      shiftF10,
      openItem,
    ]);
    expect([...studio.windows.keys()]).toEqual(["main"]);
    expect(studio.current).toBe("main");
  });

  it("fails when picking the item again opens a second window", async () => {
    const studio = studioThat("twice");

    const outcome = await railEntryWindow.run(studio.context);

    expect(outcome).toMatchObject({
      passed: false,
      code: "SECOND_WINDOW",
      note: "1 windows before, 3 after opening Inbox twice.",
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
    refusing.scriptAnswers.push("watching", "The runs window didn't open: unknown_app");
    await expect(railEntryWindow.run(refusing.context)).resolves.toMatchObject({
      code: "NO_WINDOW",
      note: "No Runs window opened from the menu. Open windows: main. The page logged: The runs window didn't open: unknown_app.",
    });

    const noMenu = studioThat();
    noMenu.windows.get("main")?.buttons.delete(openItem);
    const refused = await railEntryWindow.run(noMenu.context);
    expect(refused).toMatchObject({ passed: false, code: "NO_MENU" });
    expect([...noMenu.windows.keys()]).toEqual(["main"]);
  });
});
