import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { clickTestSteps } from "../steps.ts";
import { screenText } from "../words.ts";
import { messengerInStudio, messengerInStudioParts as parts } from "./messenger-in-studio.ts";

/** How the fake Messenger strays from the app's; it strays in nothing by default. */
interface Strays {
  /** The rail has no Messenger, as for a folder without items. */
  readonly noRailEntry?: boolean;
  /** The rail's Messenger opens no page. */
  readonly noPage?: boolean;
  /** The window's list column keeps the places. */
  readonly noWindowColumn?: boolean;
  /** The page draws its own list of chats beside the window's list column. */
  readonly listInPage?: boolean;
}

/** A demo whose rail opens Messenger's page as the app does, but for `strays`. */
function studioWithMessenger(strays: Strays = {}): { studio: FakeStudio; context: StepContext } {
  const studio = fakeStudio("Acme");
  let onMessenger = false;
  button(studio, "main", screenText.library.text, () => {
    onMessenger = false;
  });
  if (strays.noRailEntry !== true) {
    button(studio, "main", screenText.messenger.text, () => {
      onMessenger = true;
    });
  }
  const counts = (): Map<string, number> => {
    if (!onMessenger || strays.noPage === true) return new Map();
    return new Map([
      [parts.pane, 1],
      [parts.windowColumn, strays.noWindowColumn === true ? 0 : 1],
      [parts.listInPage, strays.listInPage === true ? 1 : 0],
    ]);
  };
  const driver = {
    ...studio.context.driver,
    count: async (xpath: string) => counts().get(xpath) ?? 0,
  };
  return { studio, context: { ...studio.context, driver } };
}

verifies("studio-click-test.messenger-in-studio-step", () => {
  it("passes with Messenger's page open and one list column, then opens Library and gives the size back", async () => {
    const { studio, context } = studioWithMessenger();

    await expect(messengerInStudio.run(context)).resolves.toEqual({ passed: true });
    expect(studio.clicks.slice(-2)).toEqual([screenText.messenger.text, screenText.library.text]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_MESSENGER_IN_RAIL when the rail has no Messenger", async () => {
    const { context } = studioWithMessenger({ noRailEntry: true });

    await expect(messengerInStudio.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_MESSENGER_IN_RAIL",
    });
  });

  it("fails as NO_MESSENGER_PAGE when the rail's Messenger opens no page", async () => {
    const { context } = studioWithMessenger({ noPage: true });

    await expect(messengerInStudio.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_MESSENGER_PAGE",
    });
  });

  it("fails as NO_WINDOW_LIST_COLUMN when the window's list column keeps the places", async () => {
    const { context } = studioWithMessenger({ noWindowColumn: true });

    await expect(messengerInStudio.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NO_WINDOW_LIST_COLUMN",
    });
  });

  it("fails as NOT_ONE_LIST_COLUMN when the page draws its own list, and still opens Library", async () => {
    const { studio, context } = studioWithMessenger({ listInPage: true });

    await expect(messengerInStudio.run(context)).resolves.toMatchObject({
      passed: false,
      code: "NOT_ONE_LIST_COLUMN",
    });
    expect(studio.clicks.at(-1)).toBe(screenText.library.text);
    expect(studio.resizes).toHaveLength(2);
  });

  it("runs before the file tree's step, which looks for the places in the list column", () => {
    const ids = clickTestSteps.map((step) => step.id);

    expect(ids.indexOf("messenger-in-studio")).toBe(ids.indexOf("files-tree-search") - 1);
    expect(messengerInStudio.requirements).toEqual([
      "messenger.rail-entry",
      "messenger.framed-list",
      "shell.rail-entry-page",
    ]);
  });
});
