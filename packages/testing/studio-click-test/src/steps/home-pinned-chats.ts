import { buildChatWords } from "@halonicjs/studio-feature-assistant/words";
import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { buttonNamed, clickXPathOrWhyNot, foundWithin, lastWords, xpathString } from "../screen.ts";
import { menuEntry } from "./messenger-list.ts";
import { closeDialogs, onWorkspace, openPlace } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/**
 * The chats the step starts, in the order it starts them. A Build chat takes its title from its
 * first message, so each message names its row; New chat reuses an empty draft, which Home
 * doesn't list, so each chat needs one.
 */
export const pinnedChatTitles = [
  "Acme pin one",
  "Acme pin two",
  "Acme pin three",
  "Acme pin four",
] as const;

/** How many chats Home pins per folder (`home.pinned-chats`). */
const mostPins = 3;

/**
 * The order the step pins the first three in. It differs from the order it starts them, so "the
 * last pinned first" can't pass by the list's own newest-first order.
 */
export const pinOrder = [pinnedChatTitles[2], pinnedChatTitles[0], pinnedChatTitles[1]] as const;

/** Home's words for the pins, as `home.pinned-chats` gives them. */
const homePinWords = {
  newChat: "New chat",
  pinChat: "Pin chat",
  pinsFull: "You can pin up to 3 chats.",
} as const;

/** The shown tab's page: the window keeps earlier tabs' pages mounted but hidden. */
const shownPage = "//div[@data-tab-page and not(@hidden)]";

/** The window's list column, where a wide window draws Home's list. */
const listColumn = "//*[@data-place-list]";

/** A chat's row in Home's list column, by its title. */
export function homeChatRow(title: string): string {
  return `${listColumn}//*[@data-row-id][contains(normalize-space(), ${xpathString(title)})]`;
}

/** The chat's row under "Pinned", by its title. */
export function pinnedRowOf(title: string): string {
  return `${homePinnedParts.pinnedRows}[contains(normalize-space(), ${xpathString(title)})]`;
}

/** The row at `place` (from 1) under "Pinned", when it holds `title`. */
export function pinnedAt(place: number, title: string): string {
  const row = `(${homePinnedParts.pinnedRows})[${place}]`;
  return `${row}[contains(normalize-space(), ${xpathString(title)})]`;
}

/** The open chat's ⋮ button, by its title. */
export function homeChatMenu(title: string): string {
  return `${shownPage}//button[@aria-label=${xpathString(`More actions for ${title}`)}]`;
}

/** The new draft's pane, named "New chat" until its first message titles it. */
const draftChat = `${shownPage}//section[@aria-label=${xpathString(homePinWords.newChat)}]`;

/** The parts of Home the step reads. */
export const homePinnedParts = {
  /** "New chat", first in the list column. */
  newChat: `${listColumn}${buttonNamed(homePinWords.newChat)}`,
  /**
   * The new draft's message box. Home swaps the pane only once New chat is done, so the open
   * chat's box would be found before the draft shows.
   */
  draftBox: `${draftChat}//textarea[@aria-label=${xpathString(buildChatWords.boxLabel)}]`,
  /** The new draft's Send. */
  draftSend: `${draftChat}${buttonNamed("Send")}`,
  /** The rows under "Pinned", in their order. */
  pinnedRows: `${listColumn}//div[@data-pinned-chats]//*[@data-row-id]`,
  /** "You can pin up to 3 chats." under "New chat". */
  pinsFull: `${listColumn}//p[normalize-space()=${xpathString(homePinWords.pinsFull)}]`,
} as const;

/** How long Home gets to list a chat, or redraw its list after a pin. */
const listWaitMs = 30_000;

/** Starts a chat from New chat and sends `title` in it, then waits for its row in the list. */
async function startChat(context: StepContext, title: string): Promise<StepOutcome> {
  const newChat = await clickXPathOrWhyNot(context, homePinnedParts.newChat, listWaitMs);
  if (newChat !== undefined) return { passed: false, code: "NO_NEW_CHAT", note: newChat };
  if (!(await foundWithin(context, homePinnedParts.draftBox, listWaitMs))) {
    return { passed: false, code: "NO_CHAT_BOX", note: await pageWords(context) };
  }
  await context.driver.type(homePinnedParts.draftBox, title);
  const sent = await clickXPathOrWhyNot(context, homePinnedParts.draftSend, listWaitMs);
  if (sent !== undefined) return { passed: false, code: "NO_SEND", note: sent };
  if (await foundWithin(context, homeChatRow(title), listWaitMs)) return { passed: true };
  const note = `"${title}" isn't listed: ${await pageWords(context)}`;
  return { passed: false, code: "CHAT_NOT_LISTED", note };
}

/** Opens the chat titled `title` and picks Pin chat in its ⋮ menu; says why not when it can't. */
async function pinChat(context: StepContext, title: string): Promise<string | undefined> {
  const row = `${homeChatRow(title)}//*[@role='gridcell']`;
  const opened = await clickXPathOrWhyNot(context, row, listWaitMs);
  if (opened !== undefined) return opened;
  const menu = await clickXPathOrWhyNot(context, homeChatMenu(title), listWaitMs);
  if (menu !== undefined) return menu;
  return clickXPathOrWhyNot(context, menuEntry(homePinWords.pinChat), listWaitMs);
}

/** Pins three chats in {@link pinOrder}, then reads them under "Pinned", the last pinned first. */
async function pinThree(context: StepContext): Promise<StepOutcome> {
  for (const [index, title] of pinOrder.entries()) {
    const whyNot = await pinChat(context, title);
    if (whyNot !== undefined) return { passed: false, code: "NO_PIN_CHAT", note: whyNot };
    const first = pinnedAt(1, title);
    if (!(await foundWithin(context, first, listWaitMs))) {
      const note = `"${title}" isn't first under "Pinned" after pin ${index + 1}.`;
      return { passed: false, code: "NOT_PINNED_FIRST", note };
    }
  }
  const order = [...pinOrder].reverse();
  const outOfOrder = [];
  for (const [index, title] of order.entries()) {
    if ((await context.driver.count(pinnedAt(index + 1, title))) === 0) outOfOrder.push(title);
  }
  const rows = await context.driver.count(homePinnedParts.pinnedRows);
  if (outOfOrder.length === 0 && rows === mostPins) return { passed: true };
  const note = `"Pinned" holds ${rows} rows, not ${order.join(", ")} in that order.`;
  return { passed: false, code: "PINS_OUT_OF_ORDER", note };
}

/** Pins a fourth chat and reads that the three stay and "You can pin up to 3 chats." shows. */
async function pinFourth(context: StepContext): Promise<StepOutcome> {
  const fourth = pinnedChatTitles[mostPins];
  const whyNot = await pinChat(context, fourth);
  if (whyNot !== undefined) return { passed: false, code: "NO_PIN_CHAT", note: whyNot };
  if (!(await foundWithin(context, homePinnedParts.pinsFull, listWaitMs))) {
    const note = `No "${homePinWords.pinsFull}" after a fourth pin: ${await pageWords(context)}`;
    return { passed: false, code: "NO_PINS_FULL", note };
  }
  const rows = await context.driver.count(homePinnedParts.pinnedRows);
  const fourthPinned = (await context.driver.count(pinnedRowOf(fourth))) > 0;
  if (rows === mostPins && !fourthPinned) return { passed: true };
  const among = fourthPinned ? `, "${fourth}" among them` : "";
  const note = `"Pinned" holds ${rows} rows after a fourth pin${among}.`;
  return { passed: false, code: "FOURTH_PINNED", note };
}

/** The page's last words, for a failure's note. */
async function pageWords(context: StepContext): Promise<string> {
  return lastWords(await context.driver.pageText().catch(() => ""));
}

/** Starts the four chats in Home, pins three, tries a fourth, and keeps the list's screenshot. */
async function pinInHome(context: StepContext): Promise<StepOutcome> {
  if (!(await openPlace(context, "Home"))) {
    return { passed: false, code: "NO_HOME", note: "No Home on the rail." };
  }
  for (const title of pinnedChatTitles) {
    const started = await startChat(context, title);
    if (!started.passed) return started;
  }
  const three = await pinThree(context);
  if (!three.passed) return three;
  const fourth = await pinFourth(context);
  if (!fourth.passed) return fourth;
  // The runner's own screenshot comes once the window is narrow again, where the list column
  // folds away, so the step keeps the wide window's (HAL-22607).
  return { passed: true, screenshot: await context.driver.screenshot() };
}

/**
 * The step for `home.pinned-chats` (HAL-22607): in a 1280 × 800 window, Home's New chat starts
 * four AI chats, each named by its first message; Pin chat in the ⋮ menu pins three, which show
 * under "Pinned" the last pinned first; a fourth pin keeps the three and shows "You can pin up to
 * 3 chats."; the step's screenshot is Home's list with the three pinned. It leaves them pinned.
 */
export const homePinnedChats: Step = {
  id: "home-pinned-chats",
  title: "Home: three chats pinned under Pinned, the last first; a fourth pin says up to 3",
  requirements: ["home.pinned-chats"],
  run: async (context) => {
    const workspace = await onWorkspace(context);
    if (!workspace.passed) return workspace;
    await closeDialogs(context);
    return inWideWindow(context, () => pinInHome(context));
  },
};
