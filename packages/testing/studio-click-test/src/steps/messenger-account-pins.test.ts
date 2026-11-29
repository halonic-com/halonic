import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { seedNames } from "../test-paperclip.ts";
import { words } from "../words.ts";
import { switcherTrigger } from "./connections.ts";
import { accountPinsParts, messengerAccountPins } from "./messenger-account-pins.ts";
import { chatMenu, chatRow, messengerListParts, pinnedRow } from "./messenger-list.ts";

const messenger = "Halonic Messenger";
const chats = [seedNames.agent, ...seedNames.otherAgents];
const connectedRow = `Paperclip · Acme · Board\n${words.keyPower}`;
const unusableRow = `${words.noKeyCallout}\n${words.keyPower}`;

/** How the fake Messenger's pins go wrong, if they do. */
interface Faults {
  /** How many shown pins fill them: 3, as `messenger.pinned-chats` says, unless set. */
  readonly limit?: number;
  /** The other account's pins go when this one pins. */
  readonly dropsOtherPins?: boolean;
  /** Disconnect leaves the added account connected. */
  readonly keepsConnection?: boolean;
  /** The sidebar has no account switcher. */
  readonly noSwitcher?: boolean;
  /** The Messenger lists both accounts' chats, whichever is shown. */
  readonly listsBothAccounts?: boolean;
  /** The list keeps the first account's chats after the switcher picks the second. */
  readonly listStaysOnFirst?: boolean;
  /** A removed account's pin still counts toward the shown account's 3. */
  readonly countsRemovedPins?: boolean;
  /** Reading the listed rows' sources fails from the start, or once the second account is in. */
  readonly readFails?: "always" | "afterAdd";
}

/**
 * A fake Studio with step 3's account connected, whose Add another account signs in a second
 * one, and whose Messenger keeps each account's pins and draws the shown account's: a pin of an
 * account that isn't shown or connected neither shows nor counts.
 */
function studioWithAccounts(faults: Faults = {}) {
  const studio: FakeStudio = fakeStudio(`Acme\n${connectedRow}\n${unusableRow}`);
  const pins = { first: new Set<string>(), second: new Set<string>() };
  const state = { shown: "first" as "first" | "second", secondConnected: false, open: "" };
  const disconnects: string[] = [];
  const main = studio.windows.get("main");
  const draw = () => {
    for (const name of chats) studio.elements.delete(pinnedRow(name));
    studio.elements.delete(messengerListParts.pinnedGroup);
    for (const name of pins[state.shown]) studio.elements.set(pinnedRow(name), 1);
    if (pins[state.shown].size > 0) studio.elements.set(messengerListParts.pinnedGroup, 1);
  };
  const pin = (name: string) => {
    const removed = faults.countsRemovedPins && !state.secondConnected ? pins.second.size : 0;
    if (pins[state.shown].size + removed >= (faults.limit ?? 3)) {
      studio.elements.set(accountPinsParts.pinsFullNote, 1);
      return;
    }
    if (faults.dropsOtherPins) pins[state.shown === "first" ? "second" : "first"].clear();
    pins[state.shown].add(name);
    draw();
  };
  const pick = (account: "first" | "second") => () => {
    state.shown = account === "second" && !state.secondConnected ? "first" : account;
    studio.elements.delete(accountPinsParts.pinsFullNote);
    draw();
  };
  // The list's rows name the shown account's source, as `data-row-id` does.
  const answer = studio.context.driver.runAsync;
  studio.context.driver.runAsync = async (script, args) => {
    if (!script.includes("new Set(sources)")) return answer(script, args);
    const failing = faults.readFails === "afterAdd" ? state.secondConnected : faults.readFails;
    if (failing) {
      throw new Error("javascript error");
    }
    const listed = faults.listStaysOnFirst ? "first" : state.shown;
    return JSON.stringify([`paperclip:acme-${listed}`]);
  };
  button(studio, "main", words.connectionsSection);
  button(studio, "main", words.addAccount, () => {
    if (main) main.text = `Acme\n${words.addAccountLead}`;
  });
  button(studio, "main", words.continueLabel, () => {
    if (main) main.text = `Acme\n${words.openApproval}`;
  });
  Object.assign(studio.context, {
    approveSignIn: async () => {
      state.secondConnected = true;
      if (main) main.text = `Acme\n${connectedRow}\n${unusableRow}\n${connectedRow}`;
      return undefined;
    },
    openShortcut: async (name: string) => {
      studio.windows.set(name, { text: `${chats.join("\n")} Chats`, buttons: new Map() });
      for (const chat of chats) {
        studio.elements.set(chatRow(chat), faults.listsBothAccounts ? 2 : 1);
        button(studio, name, chat, () => {
          studio.elements.delete(chatMenu(state.open));
          state.open = chat;
          studio.elements.set(chatMenu(chat), 1);
        });
        button(studio, name, chatMenu(chat));
      }
      button(studio, name, words.messengerPinChat, () => pin(state.open));
      button(studio, name, words.messengerUnpinChat, () => {
        pins[state.shown].delete(state.open);
        draw();
      });
    },
  });
  button(studio, "main", words.disconnect, () => {
    disconnects.push(state.shown);
    if (disconnects.length < 2 || faults.keepsConnection) return;
    state.secondConnected = false;
    if (main) main.text = `Acme\n${connectedRow}\n${unusableRow}\n${unusableRow}`;
  });
  if (!faults.noSwitcher) button(studio, "main", switcherTrigger);
  button(studio, "main", accountPinsParts.firstAccount, pick("first"));
  button(studio, "main", accountPinsParts.secondAccount, pick("second"));
  return { studio, pins, disconnects, state };
}

verifies("studio-click-test.messenger-account-pins", () => {
  describe("the Messenger account pins step", () => {
    it("passes when another account's pin neither counts nor goes, nor a removed one's", async () => {
      const { studio, pins, disconnects, state } = studioWithAccounts();
      await expect(messengerAccountPins.run(studio.context)).resolves.toEqual({ passed: true });
      // The seeded chat is left open, as step 12 leaves it, for the Start menu step.
      expect(state.open).toBe(seedNames.agent);
      expect(disconnects).toHaveLength(2);
      expect([...pins.first]).toEqual([]);
      expect([...pins.second]).toEqual([seedNames.agent]);
      expect(studio.current).toBe(messenger);
    });

    it("fails as PINS_FULL_TOO_SOON when the other account's pin counts, and still cleans up", async () => {
      const { studio, pins, disconnects } = studioWithAccounts({ limit: 2 });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "PINS_FULL_TOO_SOON",
      });
      expect(disconnects).toHaveLength(2);
      expect([...pins.first]).toEqual([]);
    });

    it("fails as OTHER_PIN_GONE when the first account's pins take the other's", async () => {
      const { studio } = studioWithAccounts({ dropsOtherPins: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "OTHER_PIN_GONE",
      });
    });

    it("fails as PINS_NOT_FULL when a 4th pin finds room, and unpins all four", async () => {
      const { studio, pins } = studioWithAccounts({ limit: 4 });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "PINS_NOT_FULL",
      });
      expect([...pins.first]).toEqual([]);
    });

    it("fails as REMOVED_PIN_COUNTS when a removed account's pin still counts", async () => {
      const { studio, pins } = studioWithAccounts({ countsRemovedPins: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "REMOVED_PIN_COUNTS",
        note: expect.stringContaining(seedNames.otherAgents[2]),
      });
      expect([...pins.first]).toEqual([]);
    });

    it("fails as NOT_SWITCHED, pinning nothing, when the sources can't be read", async () => {
      const { studio, pins } = studioWithAccounts({ readFails: "afterAdd" });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_SWITCHED",
        note: expect.stringContaining("the read failed"),
      });
      // A failed read never reads as the second account shown.
      expect([...pins.second]).toEqual([]);
    });

    it("fails as NOT_ONE_SOURCE, adding no account, when the first source can't be read", async () => {
      const { studio, disconnects } = studioWithAccounts({ readFails: "always" });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_ONE_SOURCE",
        note: expect.stringContaining("the read failed"),
      });
      expect(disconnects).toEqual([]);
    });

    it("fails as NOT_ONE_ACCOUNT when the list holds both accounts' chats", async () => {
      const { studio } = studioWithAccounts({ listsBothAccounts: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_ONE_ACCOUNT",
        note: expect.stringContaining("2 rows for Acme Clicky"),
      });
    });

    it("fails as NOT_SWITCHED when the list never shows the picked account's chats", async () => {
      const { studio, pins } = studioWithAccounts({ listStaysOnFirst: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_SWITCHED",
        note: expect.stringContaining("paperclip:acme-first"),
      });
      // Nothing was pinned while the list still showed the first account's chats.
      expect([...pins.second]).toEqual([]);
    });

    it("fails as NOT_DISCONNECTED when the added account stays connected", async () => {
      const { studio } = studioWithAccounts({ keepsConnection: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_DISCONNECTED",
      });
    });

    it("fails as NO_SWITCHER when the sidebar has no account switcher", async () => {
      const { studio } = studioWithAccounts({ noSwitcher: true });
      await expect(messengerAccountPins.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_SWITCHER",
      });
    });

    it("picks the switcher's first and last accounts, and the last Disconnect", () => {
      const { firstAccount, secondAccount, lastDisconnect } = accountPinsParts;
      // Only rows of the switcher's own menu, the one with Settings › Connections, count.
      const inSwitcher = `contains(., '${words.switcher.settings}')]]//*[@role='menuitemradio'])`;
      expect(firstAccount).toMatch(/^\(\/\/\*\[@role='menu'\]/);
      expect(firstAccount.endsWith(`${inSwitcher}[1]`)).toBe(true);
      expect(secondAccount.endsWith(`${inSwitcher}[last()]`)).toBe(true);
      expect(lastDisconnect).toMatch(/\)\[last\(\)\]$/);
    });
  });
});
