import type { Step, StepContext, StepOutcome } from "../runner.ts";
import {
  buttonNamed,
  clickWhenShown,
  clickXPathOrWhyNot,
  foundWithin,
  lastWords,
  xpathString,
} from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { screenText, words } from "../words.ts";
import { openAddAccount, signInAnother, unusableCount } from "./add-account.ts";
import { clickXPath, failure, showConnections, switcherTrigger } from "./connections.ts";
import {
  type Account,
  type Accounts,
  accountRows,
  accountsAfter,
  menuEntries,
  sourcesNote,
  sourcesWithin,
  storedPins,
} from "./messenger-account-sources.ts";
import {
  chatMenu,
  chatRow,
  goneWithin,
  inWideMessenger,
  listWaitMs,
  messengerListParts,
  pickInChatMenu,
  pinnedRow,
} from "./messenger-list.ts";
import { onWorkspace, onWorkspaceWithoutSettings } from "./open-demo.ts";

/** The parts of the switcher and the Messenger this step reads. */
export const accountPinsParts = {
  /** The Connect Paperclip step's account, the switcher's first row: Connections lists it first. */
  firstAccount: accountRows.first,
  /** The account this step adds, the switcher's last row. */
  secondAccount: accountRows.second,
  /** The last Disconnect in Settings › Connections: the account this step added. */
  lastDisconnect: `(${buttonNamed(words.disconnect)})[last()]`,
  /** The innermost open dialog's Disconnect: the confirmation, inside Settings' own dialog. */
  confirmDisconnect: `//dialog[@open][not(.//dialog[@open])]${buttonNamed(words.disconnect)}`,
  /**
   * "You can pin up to 3 chats.", after a pin found them all taken: the note under the list's
   * header, or the toast a window in one pane shows instead (`usePinsFullToast`). Run 46223755341
   * read only the note's `p` and found neither.
   */
  pinsFullNote: `//*[text()[normalize-space()=${xpathString(words.messengerPinsFull)}]]`,
} as const;

/**
 * The three chats the first account pins, and Tally, which takes Scout's place once the second
 * account is removed; Scout is then the 4th that finds the pins full.
 */
const [ledger, scout, tally] = seedNames.otherAgents;
const firstAccountPins = [seedNames.agent, ledger, scout] as const;

/**
 * A pin in another account neither counts toward the first account's 3 nor goes when
 * the first fills them, and once that account is removed its pin still doesn't count while the
 * first account's 3 do (`messenger.pinned-chats`, `studio-click-test.messenger-account-pins`).
 * The step adds a second account again, as the add-account step does, and disconnects it again whatever the
 * pins read; it unpins the first account's chats last.
 */
export const messengerAccountPins: Step = {
  id: "messenger-account-pins",
  title: "Messenger: another account's pin doesn't count, a removed account's neither",
  requirements: ["messenger.pinned-chats", "connections.account-switcher"],
  needs: ["add-account", "messenger-pins"],
  run: async (context) => {
    const first = await firstSource(context);
    if (typeof first !== "string") return first;
    const accounts = accountsAfter(first);
    const added = await addSecondAccount(context);
    if (!added.passed) return added;
    const outcome = await pinThenDisconnect(context, accounts);
    // Unpin whatever was read, so the pins don't outlive the step.
    const unpinned = await inAccount(context, accounts.first, () => unpinAndLeave(context));
    return outcome.passed ? unpinned : outcome;
  },
};

/** The source of the Messenger's chats while the Connect Paperclip step's account is the only one connected. */
async function firstSource(context: StepContext): Promise<string | StepOutcome> {
  let found: string | undefined;
  const read = await inWideMessenger(context, async () => {
    const listed = await sourcesWithin(context, (sources) => sources.length === 1);
    found = listed.sources.length === 1 ? listed.sources[0] : undefined;
    if (found !== undefined) return { passed: true };
    const note = `Before the second account was added, the list's sources were: ${sourcesNote(listed)}.`;
    return { passed: false, code: "NOT_ONE_SOURCE", note };
  });
  return found ?? read;
}

/** Signs in a second account from Settings › Connections, as the add-account step does. */
async function addSecondAccount(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  if (!(await showConnections(context))) return failure("NO_SETTINGS", "Settings didn't open.", "");
  const dialog = await openAddAccount(context);
  if (!dialog.passed) return dialog;
  return signInAnother(context);
}

/**
 * Pins across the two accounts, disconnects the second whatever that read, then reads in the
 * first that the removed account's pin doesn't count and the first account's 3 do.
 */
async function pinThenDisconnect(context: StepContext, accounts: Accounts): Promise<StepOutcome> {
  const pinned = await pinInBothAccounts(context, accounts);
  const removed = await disconnectSecondAccount(context);
  if (!pinned.passed) return pinned;
  if (!removed.passed) return removed;
  return inAccount(context, accounts.first, async () => {
    const counted = await removedPinUncounted(context);
    return counted.passed ? fourthPinRefused(context, scout) : counted;
  });
}

/**
 * Pins the seeded chat in the second account, 3 chats in the first with no "You can pin up to 3
 * chats.", then reads the second account's pin still there.
 */
async function pinInBothAccounts(context: StepContext, accounts: Accounts): Promise<StepOutcome> {
  const second = await inAccount(context, accounts.second, () =>
    pinChats(context, [seedNames.agent], "PINS_FULL_TOO_SOON"),
  );
  if (!second.passed) return second;
  const first = await inAccount(context, accounts.first, () =>
    pinChats(context, firstAccountPins, "PINS_FULL_TOO_SOON"),
  );
  if (!first.passed) return first;
  return inAccount(context, accounts.second, async () => {
    if (await foundWithin(context, pinnedRow(seedNames.agent), listWaitMs)) return { passed: true };
    const note = `The second account's ${seedNames.agent} wasn't under "${words.messengerPinned}".`;
    return { passed: false, code: "OTHER_PIN_GONE", note };
  });
}

/**
 * With the second account removed, unpins Scout and pins Tally: the first account then has 2
 * shown pins and the removed account's 1 hidden one, so Tally pins with no "You can pin up to 3
 * chats." unless the removed account's pin counts (`messenger.pinned-chats`).
 */
async function removedPinUncounted(context: StepContext): Promise<StepOutcome> {
  const unpinned = await unpinChat(context, scout);
  if (!unpinned.passed) return unpinned;
  return pinChats(context, [tally], "REMOVED_PIN_COUNTS");
}

/**
 * Opens each chat in turn, pins it, and reads its row under "Pinned", with no "You can pin up to 3
 * chats.", failing as `fullCode` when it shows: the names are never more than the shown account
 * has room for.
 */
async function pinChats(
  context: StepContext,
  names: readonly string[],
  fullCode: string,
): Promise<StepOutcome> {
  for (const name of names) {
    // Run 46226837486 lost the first account's Ledger and Scout pins once the second account went:
    // a pin taken while the list still held both accounts' rows lands on whichever comes first.
    const rows = await oneRowWithin(context, name);
    if (rows !== 1) {
      const note = `The list showed ${rows} rows for ${name}, not only the shown account's.`;
      return { passed: false, code: "NOT_ONE_ACCOUNT", note };
    }
    const opened = await openChat(context, name);
    if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
    const pinned = await pickInChatMenu(context, name, words.messengerPinChat);
    if (pinned !== undefined) {
      const note = `No "${words.messengerPinChat}" for ${name}. ${await menuEntries(context)} ${pinned}`;
      return { passed: false, code: "NO_PIN_CHAT", note };
    }
    // A refused pin shows the note and leaves the row where it was, so the note is read first.
    if ((await context.driver.count(accountPinsParts.pinsFullNote)) > 0) {
      const note = `"${words.messengerPinsFull}" showed for ${name}, with fewer than 3 shown pins. ${await storedPins(context)}`;
      return { passed: false, code: fullCode, note };
    }
    if (!(await foundWithin(context, pinnedRow(name), listWaitMs))) {
      const note = `${name}'s row wasn't under "${words.messengerPinned}".`;
      return { passed: false, code: "NOT_PINNED", note };
    }
  }
  return { passed: true };
}

/**
 * Opens `name`'s chat and waits for its own ··· button; says why not when it can't. Run
 * 46230319155 clicked Scout's row while the list was still moving Ledger under "Pinned", and the
 * chat that opened wasn't Scout's, so a missed open is clicked once more.
 */
async function openChat(context: StepContext, name: string): Promise<string | undefined> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const clicked = await clickXPathOrWhyNot(context, `${chatRow(name)}//button`, listWaitMs);
    if (clicked !== undefined) return clicked;
    if (await foundWithin(context, chatMenu(name), listWaitMs)) return undefined;
  }
  return `${name}'s chat didn't open: no "${words.messengerMoreActions(name)}".`;
}

/** How many rows the list shows for `name`, once it shows one, or after `listWaitMs`. */
async function oneRowWithin(context: StepContext, name: string): Promise<number> {
  let rows = await context.driver.count(chatRow(name));
  for (let waited = 0; rows !== 1 && waited < listWaitMs; waited += 1_000) {
    await context.sleep(1_000);
    rows = await context.driver.count(chatRow(name));
  }
  return rows;
}

/** A pin past the first account's 3 shown ones shows "You can pin up to 3 chats.". */
async function fourthPinRefused(context: StepContext, name: string): Promise<StepOutcome> {
  const opened = await openChat(context, name);
  if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
  const pinned = await pickInChatMenu(context, name, words.messengerPinChat);
  if (pinned !== undefined) return { passed: false, code: "NO_PIN_CHAT", note: pinned };
  if (await foundWithin(context, accountPinsParts.pinsFullNote, listWaitMs)) {
    return { passed: true };
  }
  // Which chats read as pinned, and the window's last words, say whether the 4th pin took a place.
  const shownPins: string[] = [];
  for (const chat of [...firstAccountPins, tally]) {
    if ((await context.driver.count(pinnedRow(chat))) > 0) shownPins.push(chat);
  }
  const text = await context.driver.pageText().catch(() => "");
  const stored = await storedPins(context);
  const note = `No "${words.messengerPinsFull}" for a 4th pin once the second account was removed. Pinned: ${shownPins.join(", ") || "none"}. ${stored} ${lastWords(text)}`;
  return { passed: false, code: "PINS_NOT_FULL", note };
}

/**
 * Unpins the first account's chats, then opens the seeded chat again, as the pin step leaves it: a
 * window in one pane shows only the open chat, and the Start menu shortcuts step's shortcut looks for the
 * seeded chat's name (run 46257561401 left Acme Scout open and failed it).
 */
async function unpinAndLeave(context: StepContext): Promise<StepOutcome> {
  const unpinned = await unpinAll(context);
  const reopened = await openChat(context, seedNames.agent);
  if (!unpinned.passed || reopened === undefined) return unpinned;
  return { passed: false, code: "NO_CHAT", note: reopened };
}

/** Unpins each of the four chats the first account may have pinned, and reads "Pinned" gone. */
async function unpinAll(context: StepContext): Promise<StepOutcome> {
  for (const name of [...firstAccountPins, tally]) {
    if ((await context.driver.count(pinnedRow(name))) === 0) continue;
    const unpinned = await unpinChat(context, name);
    if (!unpinned.passed) return unpinned;
  }
  if (await goneWithin(context, messengerListParts.pinnedGroup)) return { passed: true };
  const note = `"${words.messengerPinned}" stayed after ${words.messengerUnpinChat}.`;
  return { passed: false, code: "PINNED_STAYED", note };
}

/** Opens `name`'s chat, as a pin does, and picks Unpin chat. */
async function unpinChat(context: StepContext, name: string): Promise<StepOutcome> {
  const opened = await openChat(context, name);
  if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
  const unpinned = await pickInChatMenu(context, name, words.messengerUnpinChat);
  if (unpinned !== undefined) return { passed: false, code: "NO_UNPIN_CHAT", note: unpinned };
  return { passed: true };
}

/**
 * Disconnects the account this step added, the last Disconnect in Settings › Connections, and
 * waits for one more row that can't be used, as the add-account step does.
 */
async function disconnectSecondAccount(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  if (!(await showConnections(context))) return failure("NO_SETTINGS", "Settings didn't open.", "");
  const before = unusableCount(await context.driver.pageText());
  for (const button of [accountPinsParts.lastDisconnect, accountPinsParts.confirmDisconnect]) {
    if (!(await clickXPath(context, button, 5))) {
      return failure("NO_DISCONNECT", `Couldn't click ${button}.`, "");
    }
  }
  const after = await foundUnusable(context, before + 1);
  if (after) return { passed: true };
  return failure("NOT_DISCONNECTED", "The added account stayed connected.", "");
}

/** Whether Settings › Connections shows `count` rows that can't be used within 30 seconds. */
async function foundUnusable(context: StepContext, count: number): Promise<boolean> {
  for (let waited = 0; waited <= 30_000; waited += 1_000) {
    if (unusableCount(await context.driver.pageText()) >= count) return true;
    await context.sleep(1_000);
  }
  return false;
}

/**
 * Picks `account` in the main window's account switcher, which makes the Messenger show it in
 * every window, then runs `step` in the Messenger's window at the wide size once the list shows
 * only that account's chats.
 */
async function inAccount(
  context: StepContext,
  account: Account,
  step: () => Promise<StepOutcome>,
): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  // The sidebar may sit behind ☰ Places on a narrow window, as in the account switcher step.
  const opened =
    (await clickXPath(context, switcherTrigger, 3)) ||
    ((await clickWhenShown(context, screenText.places.text, 10_000)) &&
      (await clickXPath(context, switcherTrigger, 5)));
  if (!opened) return failure("NO_SWITCHER", "No account switcher in the sidebar.", "");
  const picked = await clickXPathOrWhyNot(context, account.pick, 10_000);
  if (picked !== undefined) {
    const note = `Couldn't pick ${account.name} in the account switcher: ${picked}`;
    return failure("NO_ACCOUNT", note, "");
  }
  return inWideMessenger(context, async () => {
    const listed = await sourcesWithin(context, account.isShown);
    if (account.isShown(listed.sources)) return step();
    const note = `The list never showed only ${account.name}'s chats: sources ${sourcesNote(listed)}.`;
    return { passed: false, code: "NOT_SWITCHED", note };
  });
}
