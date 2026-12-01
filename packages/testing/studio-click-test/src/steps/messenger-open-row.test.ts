import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import {
  drawComposer,
  drawRow,
  drawStyles,
  type FakeStudio,
  fakeStudio,
} from "../fake-studio.test-helper.ts";
import { seedNames } from "../test-paperclip.ts";
import { composerBoxOf } from "./conversation-look.ts";
import {
  agentChatHeader,
  agentChatRow,
  agentComposer,
  agentPictureIn,
  channelRow,
  channelTiles,
  messengerSend,
  openRowFillOf,
} from "./messenger-send.ts";

/** The open row's muted fill, as the app draws it in light. */
const rowFill = "rgb(236, 236, 240)";

/**
 * A Messenger whose sent message reaches Paperclip, drawing the agent's picture in its row and
 * header, with the row's and the tile's backgrounds as given; `shown` false is a narrow window.
 * `channelShown` lists the channel tiles drawn; `listClosesOnClick` takes the list away once a
 * row is clicked, as a narrow window does.
 */
function studioWithOpenRow(
  tileFill: string,
  shown = true,
  channelShown: readonly string[] = Object.values(channelTiles),
  listClosesOnClick = false,
): FakeStudio {
  const studio = fakeStudio("Acme");
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      // A narrow window draws only the open chat once a row is clicked.
      const buttons = new Map<string, () => void>();
      if (listClosesOnClick) {
        buttons.set(seedNames.agent, () => {
          for (const xpath of [agentChatRow, ...Object.values(channelTiles)]) {
            studio.elements.delete(xpath);
          }
        });
      }
      studio.windows.set(name, { text: `${seedNames.agent} Chat`, buttons });
    },
  });
  Object.assign(studio.context.driver, {
    pressKeys: async () => {
      studio.paperclip.comments.push(studio.typed.join(""));
    },
  });
  for (const xpath of Object.values(agentPictureIn)) studio.elements.set(xpath, 1);
  studio.elements.set(channelRow, 1);
  for (const xpath of channelShown) studio.elements.set(xpath, 1);
  drawRow(studio, { row: openRowFillOf.row, picture: openRowFillOf.tile });
  drawStyles(studio, agentChatHeader, { height: "64px", "border-bottom-width": "0px" });
  drawComposer(studio, { textarea: agentComposer, box: composerBoxOf(agentComposer) });
  if (shown) studio.elements.set(agentChatRow, 1);
  studio.backgrounds.set(openRowFillOf.row, rowFill);
  studio.backgrounds.set(openRowFillOf.tile, tileFill);
  return studio;
}

verifies("studio-click-test.messenger-open-row", () => {
  it("passes when the open chat's tile has a fill apart from its row's", async () => {
    const studio = studioWithOpenRow("rgb(255, 255, 255)");
    await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as TILE_ON_ROW_FILL when the tile has the open row's fill", async () => {
    const studio = studioWithOpenRow(rowFill);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "TILE_ON_ROW_FILL",
      note: `The open chat's row and its picture's tile are both ${rowFill}, so the tile's circle doesn't show.`,
    });
  });

  it("compares nothing in a narrow window, which shows the open chat without the list", async () => {
    const studio = studioWithOpenRow(rowFill, false);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
  });
});

verifies("studio-click-test.conversation-look", () => {
  it("fails the Messenger step as CONVERSATION_LOOK when the chat header has a line", async () => {
    const studio = studioWithOpenRow("rgb(255, 255, 255)");
    studio.styles.set(`${agentChatHeader} border-bottom-width`, "1px");
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "CONVERSATION_LOOK",
      note: "The chat header: border-bottom-width 1px, not 0px.",
    });
  });

  it("fails the Messenger step as CONVERSATION_LOOK when the message box has 24px corners", async () => {
    const studio = studioWithOpenRow("rgb(255, 255, 255)");
    studio.styles.set(`${composerBoxOf(agentComposer)} border-top-left-radius`, "24px");
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "CONVERSATION_LOOK",
      note: "The message box: border-top-left-radius 24px, not 26px.",
    });
  });
});

verifies("studio-click-test.messenger-channel-picture", () => {
  const wide = "rgb(255, 255, 255)";
  const both = Object.values(channelTiles);

  it("passes when the channel's row draws a front and a behind tile", async () => {
    const studio = studioWithOpenRow(wide, true, both);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as NO_CHANNEL_PICTURE when the row shows a single neutral tile", async () => {
    const studio = studioWithOpenRow(wide, true, []);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "NO_CHANNEL_PICTURE",
      note: `${seedNames.channel}'s row has no drawn front tile and behind tile.`,
    });
  });

  it("fails naming the behind tile when only the front tile is drawn", async () => {
    const studio = studioWithOpenRow(wide, true, [channelTiles["front tile"]]);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "NO_CHANNEL_PICTURE",
      note: `${seedNames.channel}'s row has no drawn behind tile.`,
    });
  });

  it("fails naming the front tile when only the behind tile is drawn", async () => {
    const studio = studioWithOpenRow(wide, true, [channelTiles["behind tile"]]);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "NO_CHANNEL_PICTURE",
      note: `${seedNames.channel}'s row has no drawn front tile.`,
    });
  });

  it("fails as NO_CHANNEL when the list has no channel row", async () => {
    const studio = studioWithOpenRow(wide, true, []);
    studio.elements.delete(channelRow);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "NO_CHANNEL",
      note: `${seedNames.channel} is not in the Messenger's list.`,
    });
  });

  it("fails a missing picture when the list is gone after the click", async () => {
    const studio = studioWithOpenRow(wide, true, [], true);
    await expect(messengerSend.run(studio.context)).resolves.toMatchObject({
      code: "NO_CHANNEL_PICTURE",
    });
  });

  it("reads both tiles before the click, as a narrow window draws no list after it", async () => {
    const studio = studioWithOpenRow(wide, true, both, true);
    await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toContain(seedNames.agent);
  });
});
