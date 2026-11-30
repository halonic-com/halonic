import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  button,
  drawFilterChip,
  drawStyles,
  type FakeStudio,
  fakeStudio,
} from "./fake-studio.test-helper.ts";
import { ownBubbleWith } from "./steps/conversation-look.ts";
import { probeMessage } from "./steps/engine-answers.ts";
import { firstFilterChip } from "./steps/filter-chip-look.ts";
import { chatComesBack, keyHeld, keyMessage, openPlacesButton, writerBox } from "./steps/try-it.ts";
import { clickTestSteps } from "./steps.ts";
import { keys } from "./webdriver.ts";
import { closeSettingsLabel, screenText } from "./words.ts";

const { agents, keyLine, library, places, sendAnyway, writer } = screenText;

function main(studio: FakeStudio) {
  const window = studio.windows.get("main");
  if (window === undefined) throw new Error("no main window");
  return window;
}

/** Shows Writer's chat with `text`: its message box, and the Agents back link. */
function showWriter(studio: FakeStudio, text: string, onAgents: () => void) {
  main(studio).text = `Writer ${text}`;
  button(studio, "main", writerBox);
  button(studio, "main", agents.text, onAgents);
}

/** Shows the Agents list, with its Hub chips, whose Writer row opens Writer's chat with `saved`. */
function showAgents(studio: FakeStudio, saved: string) {
  main(studio).text = "Agents Writer";
  drawFilterChip(studio, firstFilterChip);
  main(studio).buttons.delete(writerBox);
  main(studio).buttons.delete(agents.text);
  button(studio, "main", writer.text, () => showWriter(studio, saved, () => undefined));
}

/** A workspace on Writer's chat after the engine step; Writer opened again shows `saved`. */
function studioOnWriter(saved: string): FakeStudio {
  const studio = fakeStudio("");
  showWriter(studio, probeMessage, () => showAgents(studio, saved));
  drawStyles(studio, ownBubbleWith(probeMessage), {
    "border-top-left-radius": "7.5px",
    "background-color": "rgb(219, 231, 254)",
  });
  return studio;
}

/**
 * A workspace with an Inbox tab active, as the card steps leave it (run 46192747538): its Places
 * list holds only the Inbox until Library is opened ({@link openLibrary}).
 */
function studioOnInbox(): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", places.text);
  drawStyles(studio, ownBubbleWith(probeMessage), {
    "border-top-left-radius": "7.5px",
    "background-color": "rgb(219, 231, 254)",
  });
  return studio;
}

/** Library on the rail: its entry holds Agents, so Places then lists Agents. */
function openLibrary(studio: FakeStudio) {
  button(studio, "main", places.text, () => {
    button(studio, "main", agents.text, () => showAgents(studio, probeMessage));
  });
}

/** Writer's chat, whose Enter holds a message with a key until Send anyway. */
function studioWithKeyCheck(onEnter: (studio: FakeStudio) => void): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", writerBox);
  button(studio, "main", keys.enter, () => onEnter(studio));
  return studio;
}

function holdsTheKey(studio: FakeStudio) {
  main(studio).text = `Acme ${keyLine.text}`;
  button(studio, "main", sendAnyway.text, () => {
    main(studio).text = `Acme ${keyMessage} Writer replied.`;
  });
}

verifies("studio-click-test.try-it-steps", () => {
  // Straight after them, as the requirement says; the places step (HAL-18870) may follow.
  it("come straight after the Settings steps reopened the demo", () => {
    const ids = clickTestSteps.map((step) => step.id);
    const lastSettings = ids.indexOf("settings-host-sections");
    expect(ids.slice(lastSettings, lastSettings + 3)).toEqual([
      "settings-host-sections",
      "try-it-saved",
      "try-it-key",
    ]);
  });

  describe("the chat-comes-back step, the chat comes back", () => {
    // Run 45712554139: the Settings a step before left open covered the window.
    it("closes a Settings left open first", async () => {
      const studio = studioOnWriter(probeMessage);
      button(studio, "main", closeSettingsLabel);
      await expect(chatComesBack.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks[0]).toBe(closeSettingsLabel);
    });

    it("goes back to Agents, opens Writer again and finds the engine step's message", async () => {
      const studio = studioOnWriter(probeMessage);
      await expect(chatComesBack.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([agents.text, writer.text, writerBox]);
    });

    it("fails as NOT_SAVED when Writer opens on an empty chat", async () => {
      const outcome = await chatComesBack.run(studioOnWriter("Chat with Writer").context);
      expect(outcome).toMatchObject({ passed: false, code: "NOT_SAVED" });
    });

    it("fails as STILL_ON_WRITER when the chat stays on screen", async () => {
      const studio = studioOnWriter(probeMessage);
      button(studio, "main", agents.text);
      await expect(chatComesBack.run(studio.context)).resolves.toMatchObject({
        code: "STILL_ON_WRITER",
      });
    });

    it("opens Agents through Places when there's no back link", async () => {
      const studio = fakeStudio("Acme");
      button(studio, "main", places.text, () => {
        button(studio, "main", agents.text, () => showAgents(studio, "Chat with Writer"));
      });
      await expect(chatComesBack.run(studio.context)).resolves.toMatchObject({
        code: "NOT_SAVED",
      });
      expect(studio.clicks).toEqual([places.text, agents.text, writer.text, writerBox]);
    });

    // Run 46192747538: the card steps left an Inbox tab, so Places listed only the Inbox.
    it("opens Library on the rail first, since Places lists Agents only beside its entry", async () => {
      const studio = studioOnInbox();
      button(studio, "main", library.text, () => openLibrary(studio));
      await expect(chatComesBack.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([
        library.text,
        places.text,
        agents.text,
        writer.text,
        writerBox,
      ]);
    });

    // In the 800 px window the open Places drawer lies over the rail, so Library can't be clicked.
    it("closes an open Places drawer before it clicks Library", async () => {
      const studio = studioOnInbox();
      button(studio, "main", openPlacesButton, () => {
        button(studio, "main", library.text, () => openLibrary(studio));
      });
      await expect(chatComesBack.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks.slice(0, 3)).toEqual([openPlacesButton, library.text, places.text]);
    });

    it("needs step 1", () => {
      expect(chatComesBack.needs).toEqual(["engine-answers"]);
    });
  });

  describe("the key-held step, a key is held", () => {
    it("sees the key line with the key out of the chat, then Send anyway sends it", async () => {
      const studio = studioWithKeyCheck(holdsTheKey);
      await expect(keyHeld.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.typed).toEqual([keyMessage]);
      expect(studio.clicks).toEqual([writerBox, keys.enter, sendAnyway.text]);
    });

    it("fails as KEY_SENT when the message shows in the chat at once", async () => {
      const studio = studioWithKeyCheck((sent) => {
        main(sent).text = `Acme ${keyMessage}`;
      });
      await expect(keyHeld.run(studio.context)).resolves.toMatchObject({ code: "KEY_SENT" });
    });

    it("fails as NO_CHAT when Writer can't be opened", async () => {
      await expect(keyHeld.run(fakeStudio("Acme").context)).resolves.toMatchObject({
        code: "NO_CHAT",
      });
    });

    it("fails as NO_KEY_LINE when nothing happens", async () => {
      const studio = studioWithKeyCheck(() => undefined);
      await expect(keyHeld.run(studio.context)).resolves.toMatchObject({ code: "NO_KEY_LINE" });
    });

    it("fails as NOT_SENT when the line stays after Send anyway", async () => {
      const studio = studioWithKeyCheck((held) => {
        holdsTheKey(held);
        button(held, "main", sendAnyway.text);
      });
      await expect(keyHeld.run(studio.context)).resolves.toMatchObject({ code: "NOT_SENT" });
    });
  });
});

verifies("studio-click-test.chips-bell-look", () => {
  it("reads the Agents list's Hub chips before it opens Writer", async () => {
    const studio = fakeStudio("");
    showWriter(studio, probeMessage, () => {
      showAgents(studio, probeMessage);
      studio.styles.set(`${firstFilterChip.chip} min-height`, "28px");
    });
    await expect(chatComesBack.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "FILTER_CHIP_LOOK",
    });
    expect(studio.clicks).toEqual([agents.text]);
  });
});

verifies("studio-click-test.conversation-look", () => {
  it("fails as BUBBLE_LOOK when the engine step's message comes back with no bubble fill", async () => {
    const studio = studioOnWriter(probeMessage);
    studio.styles.set(`${ownBubbleWith(probeMessage)} background-color`, "rgba(0, 0, 0, 0)");
    await expect(chatComesBack.run(studio.context)).resolves.toEqual({
      passed: false,
      code: "BUBBLE_LOOK",
      note: "Your message's bubble has no fill.",
    });
  });
});
