import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, drawStyles, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { seedNames } from "../test-paperclip.ts";
import { words } from "../words.ts";
import {
  chatRow,
  menuEntry,
  messengerFramedList,
  messengerListParts,
  messengerPins,
} from "./messenger-list.ts";
import { wideWindow } from "./wide-window.ts";

const messenger = "Halonic Messenger";
const borderColour = "rgb(228, 228, 231)";

/**
 * A fake Studio whose Messenger shortcut opens a window listing the seeded chat, unless `listed`
 * is false.
 */
function studioWithMessenger(listed = true): FakeStudio {
  const studio = fakeStudio("Acme");
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      const text = listed ? `${seedNames.agent} Chats` : "No connections";
      studio.windows.set(name, { text, buttons: new Map() });
      if (listed) studio.elements.set(chatRow(seedNames.agent), 1);
    },
  });
  return studio;
}

/** Draws the list column and its page with the widths and end line given, the kit's by default. */
function drawColumn(studio: FakeStudio, values: Readonly<Record<string, string>> = {}): void {
  drawStyles(studio, messengerListParts.column, {
    width: "380px",
    "border-right-width": "1px",
    "border-right-color": borderColour,
    ...values,
  });
  drawStyles(studio, messengerListParts.page, {
    width: "1200px",
    "border-top-color": borderColour,
  });
}

/**
 * Adds the Messenger's buttons for the pins step once its window is open: the seeded chat's row,
 * the chat's ··· button, and Pin chat and Unpin chat, which draw the groups as `pin` and `unpin`
 * say. The one named in `missing`, if any, isn't there to click.
 */
function withPins(
  studio: FakeStudio,
  pin: { readonly pinnedFirst: boolean } = { pinnedFirst: true },
  unpin: { readonly groupGoes: boolean } = { groupGoes: true },
  missing?: string,
): void {
  const { pinnedFirst, pinnedGroup, chatMenu } = messengerListParts;
  const open = studio.context.openShortcut;
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      await open(name);
      button(studio, messenger, seedNames.agent);
      button(studio, messenger, chatMenu);
      button(studio, messenger, words.messengerPinChat, () => {
        studio.elements.set(pinnedGroup, 1);
        if (pin.pinnedFirst) studio.elements.set(pinnedFirst, 1);
      });
      button(studio, messenger, words.messengerUnpinChat, () => {
        if (!unpin.groupGoes) return;
        studio.elements.delete(pinnedGroup);
        studio.elements.delete(pinnedFirst);
      });
      if (missing !== undefined) studio.windows.get(messenger)?.buttons.delete(missing);
    },
  });
}

verifies("studio-click-test.messenger-list", () => {
  describe("the Messenger list-column step", () => {
    it("passes on a 380px column with a 1px line in the page's colour, wide", async () => {
      const studio = studioWithMessenger();
      drawColumn(studio);
      await expect(messengerFramedList.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.resizes).toEqual([wideWindow, { width: 800, height: 600 }]);
      expect(studio.current).toBe(messenger);
    });

    it("fails as LIST_COLUMN_WIDTH, naming both widths, when the column isn't 34%", async () => {
      const studio = studioWithMessenger();
      drawColumn(studio, { width: "300px" });
      const outcome = await messengerFramedList.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "LIST_COLUMN_WIDTH" });
      expect(outcome.passed ? "" : outcome.note).toContain("300px of 1200px");
    });

    it("fails as LIST_COLUMN_LINE when the column has no end line", async () => {
      const studio = studioWithMessenger();
      drawColumn(studio, { "border-right-width": "0px" });
      await expect(messengerFramedList.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "LIST_COLUMN_LINE",
      });
    });

    it("fails as LIST_COLUMN_LINE, naming both colours, when the line isn't the page's", async () => {
      const studio = studioWithMessenger();
      drawColumn(studio, { "border-right-color": "rgb(0, 0, 0)" });
      const outcome = await messengerFramedList.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "LIST_COLUMN_LINE" });
      expect(outcome.passed ? "" : outcome.note).toContain(
        `rgb(0, 0, 0), not 1px in the page's ${borderColour}`,
      );
    });

    it("fails as NO_LIST_COLUMN when the Messenger shows none", async () => {
      const studio = studioWithMessenger();
      await expect(messengerFramedList.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_LIST_COLUMN",
      });
    });

    it("fails as NO_CHAT when the Messenger never lists the seeded chat", async () => {
      const studio = studioWithMessenger(false);
      await expect(messengerFramedList.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_CHAT",
      });
      expect(studio.resizes).toEqual([]);
    });

    /**
     * A Messenger whose window opens on Acme Scout's chat, in one pane, listing `listed` once
     * wide.
     */
    function studioOnScoutsChat(listed: readonly string[]): FakeStudio {
      const studio = studioWithMessenger(false);
      Object.assign(studio.context, {
        openShortcut: async (name: string) => {
          const text = `Back to chats ${seedNames.otherAgents[1]} Ask for an update`;
          studio.windows.set(name, { text, buttons: new Map() });
          for (const chat of listed) studio.elements.set(chatRow(chat), 1);
        },
      });
      return studio;
    }

    it("goes on when the Messenger opens on another seeded chat and lists the seeded one wide", async () => {
      // Run 46245409707: the window kept Acme Scout's chat open, so the list wasn't drawn.
      const studio = studioOnScoutsChat([seedNames.agent, seedNames.otherAgents[1]]);
      await expect(messengerFramedList.run(studio.context)).resolves.not.toMatchObject({
        code: "NO_CHAT",
      });
      expect(studio.resizes).not.toEqual([]);
    });

    it("fails as NO_CHAT when the wide window doesn't list the seeded chat", async () => {
      const studio = studioOnScoutsChat([seedNames.otherAgents[1]]);
      await expect(messengerFramedList.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_CHAT",
        note: expect.stringContaining("Messenger:"),
      });
    });
  });

  describe("the Messenger pins step", () => {
    it("passes when Pin chat puts the row first under Pinned and Unpin chat takes it", async () => {
      const studio = studioWithMessenger();
      withPins(studio);
      await expect(messengerPins.run(studio.context)).resolves.toEqual({ passed: true });
      expect(
        studio.clicks.filter((name) => name.startsWith("Pin") || name.startsWith("Unpin")),
      ).toEqual([words.messengerPinChat, words.messengerUnpinChat]);
    });

    it("fails as NOT_PINNED_FIRST when no Pinned group comes first, and still unpins", async () => {
      const studio = studioWithMessenger();
      withPins(studio, { pinnedFirst: false });
      await expect(messengerPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_PINNED_FIRST",
      });
      expect(studio.clicks).toContain(words.messengerUnpinChat);
    });

    it("fails as PINNED_STAYED when Unpin chat leaves the Pinned group", async () => {
      const studio = studioWithMessenger();
      withPins(studio, { pinnedFirst: true }, { groupGoes: false });
      await expect(messengerPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "PINNED_STAYED",
      });
    });

    it.each([
      ["NO_CHAT", seedNames.agent],
      ["NO_PIN_CHAT", words.messengerPinChat],
      ["NO_UNPIN_CHAT", words.messengerUnpinChat],
    ])("fails as %s when %s can't be clicked", async (code, missing) => {
      const studio = studioWithMessenger();
      withPins(studio, undefined, undefined, missing);
      await expect(messengerPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code,
      });
    });

    it("reads the row under a Pinned heading, above the Chats list", () => {
      const { pinnedFirst } = messengerListParts;
      expect(pinnedFirst).toContain(`h3[normalize-space()='${words.messengerPinned}']`);
      expect(pinnedFirst).toContain(`following::ul[@aria-label='${words.messengerChats}']`);
      expect(menuEntry(words.messengerPinChat)).toContain("@role='menuitem'");
    });
  });
});
