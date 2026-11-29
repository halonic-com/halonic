import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathOrWhyNot, foundWithin, lastWords, xpathString } from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { words } from "../words.ts";
import { openAppWindow } from "./app-window.ts";
import { agentChatRow } from "./messenger-send.ts";
import { onWorkspace } from "./open-demo.ts";
import { listColumnWidthMismatch } from "./settings-two-columns.ts";
import { inWideWindow } from "./wide-window.ts";

/** A chat's row in the list, by the agent it's with. */
export function chatRow(name: string): string {
  return `//li[@data-row-id][contains(normalize-space(), ${xpathString(name)})]`;
}

/**
 * A chat's row in a group headed "Pinned" that comes before the Chats list, so the read fails
 * when the row is pinned but the group isn't first, even with one chat seeded.
 */
export function pinnedRow(name: string): string {
  return (
    `//div[@data-pinned-chats][h3[normalize-space()=${xpathString(words.messengerPinned)}]]` +
    `[following::ul[@aria-label=${xpathString(words.messengerChats)}]]` +
    `//li[@data-row-id][contains(normalize-space(), ${xpathString(name)})]`
  );
}

/** The open chat's ··· button, by the agent it's with. */
export function chatMenu(name: string): string {
  return `//button[@aria-label=${xpathString(words.messengerMoreActions(name))}]`;
}

/** The parts of the Messenger's page the two steps read. */
export const messengerListParts = {
  /** The list column (`messenger.framed-list`). */
  column: "//nav[@data-part='list-column']",
  /** The framed page the list column sits on: it takes 34% of its width and shares its line. */
  page: "//nav[@data-part='list-column']/..",
  /** The seeded chat's row, to open it. */
  row: `${agentChatRow}//button`,
  /** The open chat's ··· button. */
  chatMenu: chatMenu(seedNames.agent),
  /** The pinned chats' group, whatever it holds (`messenger.pinned-chats`). */
  pinnedGroup: "//div[@data-pinned-chats]",
  /** The seeded chat's row first, under "Pinned". */
  pinnedFirst: pinnedRow(seedNames.agent),
} as const;

/** An entry in the open menu, such as Pin chat. */
export function menuEntry(text: string): string {
  return `//*[@role='menuitem' and normalize-space()=${xpathString(text)}]`;
}

/** How long the Messenger gets to draw its list, or redraw it after a pin or unpin. */
export const listWaitMs = 10_000;

/**
 * Step 11: in a 1280 × 800 Messenger window, the list column is 34% of the page, within 208 to
 * 380px, and ends in a 1px line in the border colour, the page's own line
 * (`studio-click-test.messenger-list`).
 */
export const messengerFramedList: Step = {
  id: "messenger-framed-list",
  title: "Messenger: the list column's width and its end line",
  requirements: ["messenger.framed-list", "kit.list-column"],
  needs: ["messenger-send"],
  run: (context) => inWideMessenger(context, () => readListColumn(context)),
};

/**
 * Step 12: Pin chat in the open chat's ··· menu puts its row first, under "Pinned"; Unpin chat
 * takes "Pinned" away again, so the pin doesn't outlive the step
 * (`studio-click-test.messenger-list`).
 */
export const messengerPins: Step = {
  id: "messenger-pins",
  title: "Messenger: Pin chat puts the chat first, Unpin chat takes it back",
  requirements: ["messenger.pinned-chats"],
  needs: ["messenger-send"],
  run: (context) => inWideMessenger(context, () => pinAndUnpin(context)),
};

/** Reads the list column's width against its page, and its end line against the page's line. */
async function readListColumn(context: StepContext): Promise<StepOutcome> {
  const { driver } = context;
  const { column, page } = messengerListParts;
  if (!(await foundWithin(context, column, listWaitMs))) {
    return { passed: false, code: "NO_LIST_COLUMN", note: "The Messenger showed no list column." };
  }
  const width = Number.parseFloat(await driver.cssValue(column, "width"));
  const room = Number.parseFloat(await driver.cssValue(page, "width"));
  const wrongWidth = listColumnWidthMismatch(width, room);
  if (wrongWidth !== undefined) {
    return { passed: false, code: "LIST_COLUMN_WIDTH", note: wrongWidth };
  }
  const lineWidth = await driver.cssValue(column, "border-right-width");
  const lineColour = await driver.cssValue(column, "border-right-color");
  const pageColour = await driver.cssValue(page, "border-top-color");
  if (lineWidth === "1px" && lineColour === pageColour) return { passed: true };
  const drawn = `${lineWidth || "missing"} line in ${lineColour || "no colour"}`;
  const note = `The list column ends in a ${drawn}, not 1px in the page's ${pageColour}.`;
  return { passed: false, code: "LIST_COLUMN_LINE", note };
}

/** Opens the seeded chat, pins it and reads its row first under "Pinned", then unpins it. */
async function pinAndUnpin(context: StepContext): Promise<StepOutcome> {
  const { row, pinnedFirst, pinnedGroup } = messengerListParts;
  const opened = await clickXPathOrWhyNot(context, row, listWaitMs);
  if (opened !== undefined) return { passed: false, code: "NO_CHAT", note: opened };
  const pinned = await pickInChatMenu(context, seedNames.agent, words.messengerPinChat);
  if (pinned !== undefined) return { passed: false, code: "NO_PIN_CHAT", note: pinned };
  const shown = await foundWithin(context, pinnedFirst, listWaitMs);
  // Unpin whatever was read, so a failed read doesn't leave the pin for the steps after it.
  const unpinned = await pickInChatMenu(context, seedNames.agent, words.messengerUnpinChat);
  if (!shown) {
    const note = `${seedNames.agent}'s row wasn't first, under "${words.messengerPinned}".`;
    return { passed: false, code: "NOT_PINNED_FIRST", note };
  }
  if (unpinned !== undefined) return { passed: false, code: "NO_UNPIN_CHAT", note: unpinned };
  if (await goneWithin(context, pinnedGroup)) return { passed: true };
  const note = `"${words.messengerPinned}" stayed after ${words.messengerUnpinChat}.`;
  return { passed: false, code: "PINNED_STAYED", note };
}

/** Opens the open chat's ··· menu and picks `entry`; says why not when it can't. */
export async function pickInChatMenu(
  context: StepContext,
  name: string,
  entry: string,
): Promise<string | undefined> {
  const menu = await clickXPathOrWhyNot(context, chatMenu(name), listWaitMs);
  if (menu !== undefined) return menu;
  return clickXPathOrWhyNot(context, menuEntry(entry), listWaitMs);
}

/** Whether `xpath` finds nothing within {@link listWaitMs}. */
export async function goneWithin(context: StepContext, xpath: string): Promise<boolean> {
  for (let waited = 0; waited <= listWaitMs; waited += 1_000) {
    if ((await context.driver.count(xpath)) === 0) return true;
    await context.sleep(1_000);
  }
  return false;
}

/**
 * Puts the main window on a workspace, as `messenger-send` does, so a step before this one that
 * failed doesn't fail it too; brings the Messenger's window back with its chat listed; and runs
 * `step` in it at the wide window's size through `inWideWindow`, with its guards.
 */
export async function inWideMessenger(
  context: StepContext,
  step: () => Promise<StepOutcome>,
): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  // Any seeded chat will do: a window in one pane may keep another chat open, with the list
  // behind "Back to chats" until `inWideWindow` widens it (run 46245409707).
  const seeded = [seedNames.agent, ...seedNames.otherAgents];
  const window = await openAppWindow(context, "Halonic Messenger", (text) =>
    seeded.some((name) => text.includes(name)),
  );
  if (!window.opened) {
    return { passed: false, code: "NO_CHAT", note: `Messenger: ${lastWords(window.text)}` };
  }
  // openAppWindow left the session on the Messenger's window. Once it's wide, the list shows
  // beside the open chat, and the seeded chat has to be listed
  // (`studio-click-test.messenger-list`).
  return inWideWindow(
    context,
    () => withSeededChatListed(context, step),
    async () => undefined,
  );
}

/** Runs `step` once the seeded chat's row shows, or fails as `NO_CHAT` with the window's words. */
async function withSeededChatListed(
  context: StepContext,
  step: () => Promise<StepOutcome>,
): Promise<StepOutcome> {
  if (await foundWithin(context, chatRow(seedNames.agent), listWaitMs)) return step();
  const text = await context.driver.pageText().catch(() => "");
  return { passed: false, code: "NO_CHAT", note: `Messenger: ${lastWords(text)}` };
}
