import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickRow, foundWithin, lastWords } from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { keys } from "../webdriver.ts";
import { words } from "../words.ts";
import { openAppWindow } from "./app-window.ts";
import { chatHeaderLook, composerLook } from "./conversation-look.ts";
import { onWorkspace } from "./open-demo.ts";
import { sidebarRowSize } from "./plain-row-size.ts";

/** What the messenger send step sends. */
export const messengerProbe = "Click test: hello from Messenger";

/** A kit Avatar whose picture is drawn says so; the initials never do (`kit.avatar-picture`). */
const drawnPicture = "//*[@data-picture='drawn']";

/** The seeded agent's row in the chat list, a kit `PlainRow`. */
export const agentChatRow = `//li[@data-row-id][contains(normalize-space(), '${seedNames.agent}')]`;

/** The open chat's header, a kit `ContentHeader`. */
export const agentChatHeader = `//header[.//h2[contains(normalize-space(), '${seedNames.agent}')]]`;

/** The open chat's message box. */
export const agentComposer = `//textarea[@aria-label='${words.messengerComposer(seedNames.agent)}']`;

/** Where the inbox answer step looks for the seeded agent's picture: its chat row and the open chat's header. */
export const agentPictureIn = {
  "chat row": `${agentChatRow}${drawnPicture}`,
  header: `${agentChatHeader}${drawnPicture}`,
} as const;

/** The open chat's row, filled `surface-muted`, and its picture's tile on that fill. */
export const openRowFillOf = {
  row: `${agentChatRow}/button`,
  tile: agentPictureIn["chat row"],
} as const;

/** The seeded channel's row in the list, and its picture's two members' tiles. */
export const channelRow = `//li[@data-row-id][contains(normalize-space(), '${seedNames.channel}')]`;
export const channelTiles = {
  "front tile": `${channelRow}//*[@data-channel-picture]/*[@data-member='front']${drawnPicture}`,
  "behind tile": `${channelRow}//*[@data-channel-picture]/*[@data-member='behind']${drawnPicture}`,
} as const;

/** How long the Messenger gets to read and draw a picture once its place shows. */
const pictureWaitMs = 10_000;

/**
 * In Halonic Messenger, the seeded chat with Acme Clicky takes a
 * message, and the test Paperclip has it as a comment on that chat. The
 * chat's row and its header show Acme Clicky's picture, which Paperclip gives
 * every agent, not its initials (HAL-19151). The seeded channel's row shows its lead's and one
 * more member's pictures, a front and a behind tile, not one neutral tile (HAL-20212). On the
 * open chat's filled row, the picture's tile keeps a fill of its own, so its circle shows
 * (HAL-19751). The row is exactly 72px high and its picture 48px (HAL-20558, HAL-20675). The
 * chat's header and message box have the new design's sizes (HAL-20763).
 */
export const messengerSend: Step = {
  id: "messenger-send",
  title: "Messenger: a message arrives as a comment on Paperclip",
  requirements: [
    "studio.focused-app-window",
    "messenger.chat-rows",
    "messenger.send-text",
    "messenger.agent-pictures",
    "messenger.channel-picture",
    "kit.avatar-picture",
    "kit.avatar-on-row-fill",
    "kit.plain-row-size",
    "kit.content-header",
    "kit.prompt-look",
  ],
  needs: ["connect-paperclip"],
  run: async (context) => {
    // A restarted app is on Welcome, whose windows have no workspace and so no connection.
    const workspace = await onWorkspace(context);
    if (!workspace.passed) return workspace;
    // The Messenger empty state step's window may still be open: the shortcut brings it back, and it must now list the
    // chat. WebDriver closing it instead left the shortcut with no window (run 45730163649).
    const window = await openAppWindow(context, "Halonic Messenger", (text) =>
      text.includes(seedNames.agent),
    );
    if (!window.opened) {
      return { passed: false, code: "NO_CHAT", note: `Messenger: ${lastWords(window.text)}` };
    }
    // The row is read before the click: a narrow window shows only the open chat after it.
    const rowPicture = await pictureShows(context, agentPictureIn["chat row"]);
    const channel = await channelPictureShows(context);
    const size = await sidebarRowSize(context, "The Messenger's chat row", {
      row: openRowFillOf.row,
      picture: openRowFillOf.tile,
    });
    await clickRow(context, seedNames.agent, 10_000);
    const sent = await sendProbe(context);
    if (!sent.passed) return sent;
    const header = await chatHeaderLook(context, agentChatHeader);
    if (!header.passed) return header;
    const composer = await composerLook(context, agentComposer);
    if (!composer.passed) return composer;
    const headerPicture = await pictureShows(context, agentPictureIn.header);
    const missing = [rowPicture ? [] : ["chat row"], headerPicture ? [] : ["header"]].flat();
    if (missing.length > 0) {
      return {
        passed: false,
        code: "NO_AGENT_PICTURE",
        note: `${seedNames.agent}'s ${missing.join(" and ")} showed its initials, not its picture.`,
      };
    }
    if (!channel.passed) return channel;
    const tile = await tileOnOpenRow(context);
    if (!tile.passed) return tile;
    return size;
  },
};

/**
 * Fails when the channel's row shows anything but a lead's and one more member's drawn tile. Read
 * before the click, with the row: a narrow window shows only the open chat after it.
 */
async function channelPictureShows(context: StepContext): Promise<StepOutcome> {
  const missing: string[] = [];
  for (const [name, xpath] of Object.entries(channelTiles)) {
    if (!(await pictureShows(context, xpath))) missing.push(name);
  }
  if (missing.length === 0) return { passed: true };
  // Both tiles missing may mean no list at all: say that, not a wrong picture.
  if (
    missing.length === Object.keys(channelTiles).length &&
    (await context.driver.count(channelRow)) === 0
  ) {
    return {
      passed: false,
      code: "NO_CHANNEL",
      note: `${seedNames.channel} is not in the Messenger's list.`,
    };
  }
  return {
    passed: false,
    code: "NO_CHANNEL_PICTURE",
    note: `${seedNames.channel}'s row has no drawn ${missing.join(" and ")}.`,
  };
}

/**
 * Compares the backgrounds the app drew for the open chat's row and its picture's tile: the same
 * colour means the tile's circle vanished into the row's fill (`kit.avatar-on-row-fill`). A narrow
 * window shows only the open chat, with no list, so there is nothing to compare.
 */
async function tileOnOpenRow(context: StepContext): Promise<StepOutcome> {
  if ((await context.driver.count(agentChatRow)) === 0) return { passed: true };
  const row = await context.driver.cssValue(openRowFillOf.row, "background-color");
  const tile = await context.driver.cssValue(openRowFillOf.tile, "background-color");
  if (row !== tile) return { passed: true };
  return {
    passed: false,
    code: "TILE_ON_ROW_FILL",
    note: `The open chat's row and its picture's tile are both ${row}, so the tile's circle doesn't show.`,
  };
}

/** Types the probe in the open chat, sends it, and waits for it as a comment on Paperclip. */
async function sendProbe(context: StepContext): Promise<StepOutcome> {
  const box = agentComposer;
  const typed = await context.driver.type(box, messengerProbe).then(
    () => true,
    () => false,
  );
  if (!typed) return { passed: false, code: "NO_COMPOSER", note: `No box ${box}.` };
  await context.driver.pressKeys([keys.enter]);
  for (let tries = 0; tries < 15; tries += 1) {
    const comments = await context.paperclip.chatComments();
    if (comments.some((body) => body.includes(messengerProbe))) return { passed: true };
    await context.sleep(2_000);
  }
  return {
    passed: false,
    code: "NOT_ON_PAPERCLIP",
    note: "The message never reached the chat on the test Paperclip.",
  };
}

/** Whether a drawn picture shows at `xpath` within {@link pictureWaitMs}. */
function pictureShows(context: StepContext, xpath: string): Promise<boolean> {
  return foundWithin(context, xpath, pictureWaitMs);
}
