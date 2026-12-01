import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  button,
  drawComposer,
  drawFilterChip,
  drawRow,
  drawRowFit,
  drawStyles,
  type FakeStudio,
  fakeStudio,
  shellDialogKey,
} from "./fake-studio.test-helper.ts";
import { placesList } from "./screen.ts";
import { composerBoxOf } from "./steps/conversation-look.ts";
import { firstProjectChip } from "./steps/filter-chip-look.ts";
import { cardRowParts, inboxAnswer } from "./steps/inbox-answer.ts";
import {
  agentChatHeader,
  agentComposer,
  agentPictureIn,
  channelTiles,
  messengerProbe,
  messengerSend,
  openRowFillOf,
} from "./steps/messenger-send.ts";
import { overviewRecap, searchTask } from "./steps/search-overview.ts";
import { disconnect, startMenuShortcuts } from "./steps/shortcuts-disconnect.ts";
import { seedNames } from "./test-paperclip.ts";
import { keys } from "./webdriver.ts";
import { buttonLabels, screenText, words } from "./words.ts";

/** The shell's confirmation before a risky approve, and its yes. */
const riskyApprove = shellDialogKey(
  buttonLabels.riskyApproveTitle.text,
  buttonLabels.riskyApproveButton.text,
);

function main(studio: FakeStudio) {
  const window = studio.windows.get("main");
  if (window === undefined) throw new Error("no main window");
  return window;
}

/** A connected Studio on a workspace, with the Places list holding `places` and the card's row. */
function connectedStudio(places: Record<string, () => void>): FakeStudio {
  const studio = fakeStudio("Acme");
  drawRow(studio, cardRowParts);
  drawRowFit(studio, cardRowParts);
  button(studio, "main", screenText.places.text, () => {
    for (const [name, open] of Object.entries(places)) button(studio, "main", name, open);
  });
  return studio;
}

/** Opens a window named after each shortcut, showing `text`, the way the app does. */
function shortcutsOpen(studio: FakeStudio, texts: Record<string, string>) {
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      studio.shortcuts.push(name);
      studio.windows.set(name, { text: texts[name] ?? "", buttons: new Map() });
    },
  });
}

verifies("studio-click-test.paperclip-steps", () => {
  describe("the add-account step, the Inbox card", () => {
    /**
     * A card whose Approve reaches the test Paperclip, or, with `reaches` false, doesn't. With
     * `staleLine`, the Inbox shows that line over it; with `staleAfter`, over the list after the
     * answer, as a narrow window shows it once the card closed. With `asks` false, Approve opens
     * no shell confirmation.
     */
    function studioWithCard(
      reaches = true,
      staleLine = "",
      staleAfter = "",
      asks = true,
      chip: { minHeight: string } | null = { minHeight: "32px" },
    ): FakeStudio {
      const studio = connectedStudio({
        [screenText.inbox.text]: () => {
          if (chip) drawFilterChip(studio, firstProjectChip, chip);
          main(studio).text = `Needs you ${screenText.strategyApproval.text}`;
          button(studio, "main", screenText.strategyApproval.text, () => {
            // A narrow window shows only the open card, so the row leaves the list.
            studio.elements.delete(cardRowParts.row);
            main(studio).text = `${staleLine}${screenText.strategyApproval.text} ${seedNames.card}`;
            // The seeded approve_ceo_strategy is risky: Approve opens the shell's own confirmation
            // (HAL-21189). A request_board_approval is normal and would open none.
            button(studio, "main", buttonLabels.approve.text, () => {
              if (!asks) return;
              studio.shellDialogs.set(riskyApprove, () => {
                if (reaches) studio.paperclip.status = "approved";
                main(studio).text = `${staleAfter}Needs you ${screenText.nothingWaiting.text} Done`;
              });
            });
          });
        },
      });
      return studio;
    }

    it("opens the card, approves it, says yes in the shell and checks Paperclip has it approved", async () => {
      // Run 46161437179: nobody answered the shell's confirmation, so the approval stayed pending.
      const studio = studioWithCard();
      await expect(inboxAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks.slice(-2)).toEqual([
        screenText.strategyApproval.text,
        buttonLabels.approve.text,
      ]);
      expect(studio.shellPresses).toEqual([riskyApprove]);
    });

    it("fails as NO_SHELL_CONFIRMATION, with the shell log, when the shell's confirmation never shows", async () => {
      const studio = studioWithCard(true, "", "", false);
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_SHELL_CONFIRMATION",
        note: expect.stringContaining("engine: crashed"),
      });
    });

    it("fails as FILTER_CHIP_LOOK before the click when the project chip is 36px", async () => {
      const studio = studioWithCard(true, "", "", true, { minHeight: "36px" });
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "FILTER_CHIP_LOOK",
      });
      expect(studio.clicks).not.toContain(screenText.strategyApproval.text);
    });

    it("fails as NO_FILTER_CHIPS before the click when the Inbox draws no project chip", async () => {
      const studio = studioWithCard(true, "", "", true, null);
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NO_FILTER_CHIPS",
      });
      expect(studio.clicks).not.toContain(screenText.strategyApproval.text);
    });

    it("fails as PLAIN_ROW_FIT before the click when the row's title isn't clamped", async () => {
      const studio = studioWithCard();
      drawRowFit(studio, cardRowParts, { titleClamp: "none" });
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "PLAIN_ROW_FIT",
      });
      expect(studio.clicks).not.toContain(screenText.strategyApproval.text);
    });

    it("still approves a card whose row is the wrong height, then fails as SIDEBAR_ROW_SIZE", async () => {
      const studio = studioWithCard();
      drawRow(studio, cardRowParts, "96px");
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "SIDEBAR_ROW_SIZE",
      });
      expect(studio.clicks).toContain(buttonLabels.approve.text);
      expect(studio.paperclip.status).toBe("approved");
    });

    it("measures the row before it clicks it, as a narrow window drops the list after", async () => {
      // studioWithCard's row leaves the list when clicked, so measuring after the click fails.
      const studio = studioWithCard();
      await expect(inboxAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.elements.has(cardRowParts.row)).toBe(false);
    });

    it("fails as NOT_ANSWERED_ON_PAPERCLIP when the click never reached Paperclip", async () => {
      const studio = studioWithCard(false);
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "NOT_ANSWERED_ON_PAPERCLIP",
        note: expect.stringContaining("Paperclip says pending."),
      });
    });

    it.each([
      screenText.engineShowingLast.text,
      screenText.staleInbox.text,
      screenText.agentLoadFailed.text,
    ])("fails as STALE_INBOX when the card shows under the line %s", async (line) => {
      const studio = studioWithCard(true, `${line} `);
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "STALE_INBOX",
      });
    });

    it("fails as STALE_INBOX when the line shows over the list after the answer, naming the load", async () => {
      // Run 45807805141: the card hid the list and its line, so the add-account step passed over a stale Inbox.
      const studio = studioWithCard(true, "", `${screenText.engineShowingLast.text} `);
      studio.rootAttributes.set("data-failed", "proposals host_unavailable");
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "STALE_INBOX",
        note: expect.stringContaining("Failed load: proposals host_unavailable"),
      });
    });

    /**
     * A card that stays open once answered, with its "Answered at" line, as run 45834340178
     * showed it; Back to Inbox shows the list, with `staleLine` over it.
     */
    function studioKeepingCard(staleLine = ""): FakeStudio {
      const studio = connectedStudio({
        [screenText.inbox.text]: () => {
          drawFilterChip(studio, firstProjectChip);
          main(studio).text = `Needs you ${screenText.strategyApproval.text}`;
          button(studio, "main", screenText.strategyApproval.text, () => {
            main(studio).text = `${screenText.strategyApproval.text} ${seedNames.card}`;
            button(studio, "main", buttonLabels.approve.text, () => {
              studio.shellDialogs.set(riskyApprove, () => {
                studio.paperclip.status = "approved";
                main(studio).text = `${seedNames.card} Answered at 14:22: Approve.`;
                button(studio, "main", screenText.backToInbox.text, () => {
                  main(studio).text =
                    `${staleLine}Needs you ${screenText.nothingWaiting.text} Done`;
                });
              });
            });
          });
        },
      });
      return studio;
    }

    it("goes back to the list when the answered card stays open", async () => {
      const studio = studioKeepingCard();
      await expect(inboxAnswer.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks.slice(-1)).toEqual([screenText.backToInbox.text]);
    });

    it("fails as STALE_INBOX when the list it went back to shows the line, naming the load", async () => {
      const studio = studioKeepingCard(`${screenText.engineShowingLast.text} `);
      studio.rootAttributes.set("data-failed", "setup:sandbox unexplained");
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({
        code: "STALE_INBOX",
        note: expect.stringContaining("Failed load: setup:sandbox unexplained"),
      });
    });

    it("fails as NO_CARD when the Inbox never shows it", async () => {
      const studio = connectedStudio({ [screenText.inbox.text]: () => undefined });
      await expect(inboxAnswer.run(studio.context)).resolves.toMatchObject({ code: "NO_CARD" });
    });
  });

  describe("the inbox answer step, a Messenger message", () => {
    /** A Messenger whose sent message reaches Paperclip, drawing the agent's picture `where`. */
    function studioSending(where: readonly (keyof typeof agentPictureIn)[]): FakeStudio {
      const studio = fakeStudio("Acme");
      shortcutsOpen(studio, { "Halonic Messenger": `${seedNames.agent} Chat` });
      Object.assign(studio.context.driver, {
        pressKeys: async () => {
          studio.paperclip.comments.push(studio.typed.join(""));
        },
      });
      for (const place of where) studio.elements.set(agentPictureIn[place], 1);
      for (const xpath of Object.values(channelTiles)) studio.elements.set(xpath, 1);
      drawRow(studio, { row: openRowFillOf.row, picture: openRowFillOf.tile });
      drawStyles(studio, agentChatHeader, { height: "64px", "border-bottom-width": "0px" });
      drawComposer(studio, { textarea: agentComposer, box: composerBoxOf(agentComposer) });
      return studio;
    }

    it("sends in the seeded chat, finds it on Paperclip and sees the agent's picture", async () => {
      const studio = studioSending(["chat row", "header"]);
      await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([messengerProbe]);
    });

    it("measures the chat row before it clicks it, as a narrow window drops the list after", async () => {
      const studio = studioSending(["chat row", "header"]);
      const openChat = () => studio.elements.delete(openRowFillOf.row);
      Object.assign(studio.context, {
        openShortcut: async (name: string) => {
          studio.shortcuts.push(name);
          const buttons = new Map([[seedNames.agent, openChat]]);
          studio.windows.set(name, { text: `${seedNames.agent} Chat`, buttons });
        },
      });
      await expect(messengerSend.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toContain(seedNames.agent);
    });

    it("fails as NO_AGENT_PICTURE when the Messenger shows only the agent's initial", async () => {
      const studio = studioSending([]);
      await expect(messengerSend.run(studio.context)).resolves.toEqual({
        passed: false,
        code: "NO_AGENT_PICTURE",
        note: `${seedNames.agent}'s chat row and header showed its initials, not its picture.`,
      });
      expect(studio.paperclip.comments).toEqual([messengerProbe]);
    });

    it("fails as NO_AGENT_PICTURE naming the header when only the row draws it", async () => {
      const studio = studioSending(["chat row"]);
      await expect(messengerSend.run(studio.context)).resolves.toMatchObject({
        code: "NO_AGENT_PICTURE",
        note: expect.stringContaining("header showed its initials"),
      });
    });

    it("fails as NOT_ON_PAPERCLIP when no comment arrives", async () => {
      const studio = fakeStudio("Acme");
      shortcutsOpen(studio, { "Halonic Messenger": seedNames.agent });
      Object.assign(studio.context.driver, { pressKeys: async () => undefined });
      await expect(messengerSend.run(studio.context)).resolves.toMatchObject({
        code: "NOT_ON_PAPERCLIP",
      });
    });

    it("fails as NO_CHAT when Messenger doesn't list the seeded chat", async () => {
      const studio = fakeStudio("Acme");
      shortcutsOpen(studio, { "Halonic Messenger": words.messengerEmpty.title });
      await expect(messengerSend.run(studio.context)).resolves.toMatchObject({ code: "NO_CHAT" });
    });
  });

  describe("steps 10 and 11, search and overview", () => {
    it("searches with Ctrl+K and opens the seeded task", async () => {
      const studio = fakeStudio("Acme");
      button(studio, "main", `${keys.control}+k`, () => {
        button(studio, "main", seedNames.task);
      });
      await expect(searchTask.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([seedNames.task]);
    });

    it("fails search as NOT_FOUND when no result holds the task", async () => {
      const studio = fakeStudio("Acme No results");
      button(studio, "main", `${keys.control}+k`);
      await expect(searchTask.run(studio.context)).resolves.toMatchObject({ code: "NOT_FOUND" });
    });

    it("passes when Overview shows the recap and the blocked list", async () => {
      const studio = connectedStudio({
        [screenText.overview.text]: () => {
          main(studio).text = `${screenText.recap.text} ${screenText.nothingBlocked.text}`;
        },
      });
      await expect(overviewRecap.run(studio.context)).resolves.toEqual({ passed: true });
    });

    it("opens Overview from the Places list when the messenger send step left Overview as the open tab", async () => {
      // The messenger send step's search lands on the Overview, so the closed "1 open tab" menu holds a hidden
      // Overview button before the Places list (runs 45736847707, 45740666285).
      const studio = connectedStudio({
        [screenText.overview.text]: () => {
          main(studio).text = `${screenText.recap.text} ${screenText.nothingBlocked.text}`;
        },
      });
      main(studio).text = `${screenText.overview.text} ${screenText.recap.text}`;
      studio.shownWithin.set(screenText.overview.text, placesList);
      await expect(overviewRecap.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([screenText.places.text, screenText.overview.text]);
    });

    it("fails as NO_OVERVIEW when Places has no Overview", async () => {
      const studio = connectedStudio({});
      await expect(overviewRecap.run(studio.context)).resolves.toMatchObject({
        code: "NO_OVERVIEW",
      });
    });
  });

  describe("the pin step, the Start menu shortcuts", () => {
    it("needs a new Inbox window and the Messenger window with the chat", async () => {
      const studio = fakeStudio("Acme");
      studio.windows.set("messenger", { text: seedNames.agent, buttons: new Map() });
      shortcutsOpen(studio, { "Halonic Inbox": `Inbox ${screenText.nothingWaiting.text}` });
      await expect(startMenuShortcuts.run(studio.context)).resolves.toEqual({ passed: true });
      // Each starts a second time, to show it opens no second frame.
      expect(studio.shortcuts).toEqual([
        "Halonic Inbox",
        "Halonic Inbox",
        "Halonic Messenger",
        "Halonic Messenger",
      ]);
    });

    function studioWithInbox(): FakeStudio {
      const studio = fakeStudio("Acme");
      studio.windows.set("messenger", { text: seedNames.agent, buttons: new Map() });
      shortcutsOpen(studio, { "Halonic Inbox": `Inbox ${screenText.nothingWaiting.text}` });
      return studio;
    }

    it("fails as NO_FRAME when the Inbox has no top-level window of Halonic Inbox.exe", async () => {
      const studio = studioWithInbox();
      studio.topLevel.set("Halonic Inbox.exe", 0);
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "NO_FRAME",
        note: expect.stringContaining("Halonic Inbox.exe"),
      });
    });

    it("fails as NOT_IN_FRAME when the shortcut gave Halonic.exe a new top-level window", async () => {
      const studio = studioWithInbox();
      const open = studio.context.openShortcut;
      Object.assign(studio.context, {
        openShortcut: async (name: string) => {
          await open(name);
          studio.topLevel.set("Halonic.exe", 2);
        },
      });
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "NOT_IN_FRAME",
      });
    });

    it("fails as SECOND_FRAME when a second start opens a second frame", async () => {
      const studio = studioWithInbox();
      const open = studio.context.openShortcut;
      Object.assign(studio.context, {
        openShortcut: async (name: string) => {
          await open(name);
          const frame = `${name}.exe`;
          studio.topLevel.set(frame, studio.shortcuts.filter((each) => each === name).length);
        },
      });
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "SECOND_FRAME",
        note: expect.stringContaining("2 top-level windows of Halonic Inbox.exe"),
      });
    });

    it("fails as NO_FOCUS when typing right after the frame starts stops at the frame", async () => {
      const studio = studioWithInbox();
      studio.focus = { image: "Halonic Inbox.exe", focus: "window" };
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "NO_FOCUS",
        note: expect.stringContaining("Halonic Inbox.exe (window)"),
      });
    });

    it("doesn't take an Inbox window that was open before for the shortcut's", async () => {
      const studio = fakeStudio("Acme");
      studio.windows.set("old", {
        text: `Inbox ${screenText.nothingWaiting.text}`,
        buttons: new Map(),
      });
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "NO_WINDOW",
      });
    });

    it("fails as NO_WINDOW when a shortcut opens nothing", async () => {
      const studio = fakeStudio("Acme");
      await expect(startMenuShortcuts.run(studio.context)).resolves.toMatchObject({
        code: "NO_WINDOW",
        note: expect.stringContaining("Halonic Inbox"),
      });
    });
  });

  describe("the account pins step, Disconnect", () => {
    function studioToDisconnect(revokes: boolean): FakeStudio {
      const studio = fakeStudio("Acme");
      button(studio, "main", buttonLabels.settings.text, () => {
        main(studio).text = `${words.connectionsSection} ${words.connected}`;
        button(studio, "main", words.disconnect, () => {
          // The dialog's button has the same label: the second click confirms.
          button(studio, "main", words.disconnect, () => {
            studio.paperclip.keyWorks = !revokes;
            main(studio).text = `Disconnected Paperclip · Acme. ${words.keyRevoked}`;
          });
        });
      });
      return studio;
    }

    it("confirms, sees the revoked line and checks Paperclip refuses the key", async () => {
      const studio = studioToDisconnect(true);
      await expect(disconnect.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks.slice(-2)).toEqual([words.disconnect, words.disconnect]);
    });

    it("fails as KEY_NOT_REVOKED when the key still works", async () => {
      await expect(disconnect.run(studioToDisconnect(false).context)).resolves.toMatchObject({
        code: "KEY_NOT_REVOKED",
        note: "Paperclip: the key still works.",
      });
    });
  });
});
