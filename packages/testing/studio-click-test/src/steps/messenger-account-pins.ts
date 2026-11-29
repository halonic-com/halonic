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

/**
 * The account switcher's open menu, the one with its Settings › Connections row: an unscoped
 * `[last()]` found a row the switcher's menu doesn't show (run 46220264107).
 */
const switcherMenu = `//*[@role='menu'][.//*[@role='menuitem'][contains(., ${xpathString(words.switcher.settings)})]]`;

/** The parts of the switcher and the Messenger this step reads. */
export const accountPinsParts = {
  /** Step 3's account, the switcher's first row: Connections lists it first. */
  firstAccount: `(${switcherMenu}//*[@role='menuitemradio'])[1]`,
  /** The account this step adds, the switcher's last row. */
  secondAccount: `(${switcherMenu}//*[@role='menuitemradio'])[last()]`,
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

/** The three chats the first account pins, and the 4th that finds the pins full. */
const [ledger, scout, tally] = seedNames.otherAgents;
const firstAccountPins = [seedNames.agent, ledger, scout] as const;

/**
 * Step 12b: a pin in another account neither counts toward the first account's 3 nor goes when
 * the first fills them, and a removed account's pin doesn't count (`messenger.pinned-chats`,
 * `studio-click-test.messenger-account-pins`). The step adds a second account again, as step 8
 * does, and disconnects it again whatever the pins read; it unpins the first account's chats last.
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

/** An account in the switcher: the row that picks it, and whether the list shows only its chats. */
interface Account {
  readonly name: string;
  readonly pick: string;
  readonly isShown: (sources: readonly string[]) => boolean;
}

/** The two accounts, told apart by the source of step 3's account, the only one at the start. */
function accountsAfter(first: string): { first: Account; second: Account } {
  const one = (sources: readonly string[]) => sources.length === 1;
  return {
    first: {
      name: "the first account",
      pick: accountPinsParts.firstAccount,
      isShown: (sources) => one(sources) && sources[0] === first,
    },
    second: {
      name: "the second account",
      pick: accountPinsParts.secondAccount,
      isShown: (sources) => one(sources) && sources[0] !== first,
    },
  };
}

/** The source of the Messenger's chats while step 3's account is the only one connected. */
async function firstSource(context: StepContext): Promise<string | StepOutcome> {
  let found: string | undefined;
  const read = await inWideMessenger(context, async () => {
    const sources = await sourcesWithin(context, (listed) => listed.length === 1);
    found = sources.length === 1 ? sources[0] : undefined;
    if (found !== undefined) return { passed: true };
    const note = `Before the second account was added, the list's sources were: ${sources.join(", ") || "none"}.`;
    return { passed: false, code: "NOT_ONE_ACCOUNT", note };
  });
  return found ?? read;
}

/**
 * The sources of the Messenger's listed rows, each once, once `wanted` holds them or after
 * `listWaitMs`. Run 46254030366 pinned "the second account's" chat before the switch had landed,
 * so it was filed under the first account's source.
 */
async function sourcesWithin(
  context: StepContext,
  wanted: (sources: readonly string[]) => boolean,
): Promise<readonly string[]> {
  let sources = await listedSources(context);
  for (let waited = 0; !wanted(sources) && waited < listWaitMs; waited += 1_000) {
    await context.sleep(1_000);
    sources = await listedSources(context);
  }
  return sources;
}

/** Reads the listed rows' sources from their `data-row-id`, `<source>:chat:<id>`. */
async function listedSources(context: StepContext): Promise<readonly string[]> {
  const script = `const done = arguments[arguments.length - 1];
    const sources = [...document.querySelectorAll("li[data-row-id]")].map(
      (row) => row.getAttribute("data-row-id").split(":chat:")[0]);
    done(JSON.stringify([...new Set(sources)]));`;
  const found = await context.driver.runAsync(script, []).catch((error: unknown) => String(error));
  const text = typeof found === "string" ? found : String(found);
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Not JSON: the driver's error, which the note then shows as the one "source".
  }
  return [text];
}

/** Signs in a second account from Settings › Connections, as step 8 does. */
async function addSecondAccount(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  if (!(await showConnections(context))) return failure("NO_SETTINGS", "Settings didn't open.", "");
  const dialog = await openAddAccount(context);
  if (!dialog.passed) return dialog;
  return signInAnother(context);
}

/**
 * Pins across the two accounts, disconnects the second whatever that read, then tries a 4th pin
 * in the first.
 */
async function pinThenDisconnect(
  context: StepContext,
  accounts: { first: Account; second: Account },
): Promise<StepOutcome> {
  const pinned = await pinInBothAccounts(context, accounts);
  const removed = await disconnectSecondAccount(context);
  if (!pinned.passed) return pinned;
  if (!removed.passed) return removed;
  return inAccount(context, accounts.first, () => fourthPinRefused(context));
}

/**
 * Pins the seeded chat in the second account, 3 chats in the first with no "You can pin up to 3
 * chats.", then reads the second account's pin still there.
 */
async function pinInBothAccounts(
  context: StepContext,
  accounts: { first: Account; second: Account },
): Promise<StepOutcome> {
  const second = await inAccount(context, accounts.second, () =>
    pinChats(context, [seedNames.agent]),
  );
  if (!second.passed) return second;
  const first = await inAccount(context, accounts.first, () => pinChats(context, firstAccountPins));
  if (!first.passed) return first;
  return inAccount(context, accounts.second, async () => {
    if (await foundWithin(context, pinnedRow(seedNames.agent), listWaitMs)) return { passed: true };
    const note = `The second account's ${seedNames.agent} wasn't under "${words.messengerPinned}".`;
    return { passed: false, code: "OTHER_PIN_GONE", note };
  });
}

/**
 * Opens each chat in turn, pins it, and reads its row under "Pinned", with no "You can pin up to 3
 * chats.": the names are never more than the 3 pins the shown account has room for.
 */
async function pinChats(context: StepContext, names: readonly string[]): Promise<StepOutcome> {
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
      const note = `"${words.messengerPinsFull}" showed for ${name}, with fewer than 3 shown pins.`;
      return { passed: false, code: "PINS_FULL_TOO_SOON", note };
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

/** With the second account removed, a 4th pin in the first shows "You can pin up to 3 chats.". */
async function fourthPinRefused(context: StepContext): Promise<StepOutcome> {
  const opened = await openChat(context, tally);
  if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
  const pinned = await pickInChatMenu(context, tally, words.messengerPinChat);
  if (pinned !== undefined) return { passed: false, code: "NO_PIN_CHAT", note: pinned };
  if (await foundWithin(context, accountPinsParts.pinsFullNote, listWaitMs)) {
    return { passed: true };
  }
  // Which chats read as pinned, and the window's last words, say whether the 4th pin took a place.
  const shownPins: string[] = [];
  for (const name of [...firstAccountPins, tally]) {
    if ((await context.driver.count(pinnedRow(name))) > 0) shownPins.push(name);
  }
  const text = await context.driver.pageText().catch(() => "");
  const stored = await storedPins(context);
  const note = `No "${words.messengerPinsFull}" for a 4th pin once the second account was removed. Pinned: ${shownPins.join(", ") || "none"}. ${stored} ${lastWords(text)}`;
  return { passed: false, code: "PINS_NOT_FULL", note };
}

/**
 * The pins the page keeps on the device and the rows it lists, each with its source. Run
 * 46233833473 pinned Ledger and Scout in the first account, yet they stopped counting once the
 * second account went: this says which account's source they were kept under.
 */
async function storedPins(context: StepContext): Promise<string> {
  const script = `const done = arguments[arguments.length - 1];
    const rows = [...document.querySelectorAll("li[data-row-id]")].map(
      (row) => row.getAttribute("data-row-id") + "=" + row.innerText.split("\\n")[0]);
    done("Stored pins: " + (localStorage.getItem("halonic.messenger.pins") ?? "none") +
      ". Rows: " + rows.join(", ") + ".");`;
  const found = await context.driver.runAsync(script, []).catch((error: unknown) => String(error));
  return typeof found === "string" ? found : "";
}

/**
 * The entries of the menus the page shows, and the stored pins. Run 46249345979 opened a chat's
 * ··· menu with no "Pin chat": this says whether it offered "Unpin chat" instead.
 */
async function menuEntries(context: StepContext): Promise<string> {
  const script = `const done = arguments[arguments.length - 1];
    const entries = [...document.querySelectorAll("[role='menuitem']")].map((entry) => entry.innerText.trim());
    done("Menu: " + (entries.join(", ") || "none") + ".");`;
  const found = await context.driver.runAsync(script, []).catch((error: unknown) => String(error));
  const entries = typeof found === "string" ? found : "";
  return `${entries} ${await storedPins(context)}`;
}

/**
 * Unpins the first account's chats, then opens the seeded chat again, as step 12 leaves it: a
 * window in one pane shows only the open chat, and step 14's Start menu shortcut looks for the
 * seeded chat's name (run 46257561401 left Acme Scout open and failed it).
 */
async function unpinAndLeave(context: StepContext): Promise<StepOutcome> {
  const unpinned = await unpinAll(context);
  const reopened = await openChat(context, seedNames.agent);
  if (!unpinned.passed || reopened === undefined) return unpinned;
  return { passed: false, code: "NO_CHAT", note: reopened };
}

/** Unpins the first account's pinned chats, and reads "Pinned" gone. */
async function unpinAll(context: StepContext): Promise<StepOutcome> {
  for (const name of firstAccountPins) {
    if ((await context.driver.count(pinnedRow(name))) === 0) continue;
    const opened = await clickXPathOrWhyNot(context, `${chatRow(name)}//button`, listWaitMs);
    if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
    const unpinned = await pickInChatMenu(context, name, words.messengerUnpinChat);
    if (unpinned !== undefined) return { passed: false, code: "NO_UNPIN_CHAT", note: unpinned };
  }
  if (await goneWithin(context, messengerListParts.pinnedGroup)) return { passed: true };
  const note = `"${words.messengerPinned}" stayed after ${words.messengerUnpinChat}.`;
  return { passed: false, code: "PINNED_STAYED", note };
}

/**
 * Disconnects the account this step added, the last Disconnect in Settings › Connections, and
 * waits for one more row that can't be used, as step 8 does.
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
  // The sidebar may sit behind ☰ Places on a narrow window, as in step 4.
  const opened =
    (await clickXPath(context, switcherTrigger, 3)) ||
    ((await clickWhenShown(context, screenText.places.text, 10_000)) &&
      (await clickXPath(context, switcherTrigger, 5)));
  if (!opened) return failure("NO_SWITCHER", "No account switcher in the sidebar.", "");
  const picked = await clickXPathOrWhyNot(context, account.pick, 10_000);
  if (picked !== undefined) {
    return failure(
      "NO_ACCOUNT",
      `Couldn't pick ${account.name} in the account switcher: ${picked}`,
      "",
    );
  }
  return inWideMessenger(context, async () => {
    const sources = await sourcesWithin(context, account.isShown);
    if (account.isShown(sources)) return step();
    const note = `The list never showed only ${account.name}'s chats: sources ${sources.join(", ") || "none"}.`;
    return { passed: false, code: "NOT_SWITCHED", note };
  });
}
