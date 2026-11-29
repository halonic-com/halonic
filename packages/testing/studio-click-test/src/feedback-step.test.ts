import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "./fake-studio.test-helper.ts";
import { switcherXpath } from "./steps/demo-workspace.ts";
import {
  feedbackOffline,
  offlineNote,
  sendFeedbackDialog,
  untilRowSays,
} from "./steps/feedback-offline.ts";
import { clickTestSteps } from "./steps.ts";
import { keys } from "./webdriver.ts";
import { basicsText, buttonLabels, feedbackText, words } from "./words.ts";

const notConnectedNote = "Studio isn't connected to Paperclip";

/** How the fake window answers the feedback shortcut, Enter on the overlay and Esc. */
interface FeedbackScript {
  readonly overlayShows?: boolean;
  /** The press the window first hears; the ones before it come while it reads its connections. */
  readonly heardPress?: number;
  readonly dialogOpens?: boolean;
  readonly note?: string;
  readonly escapeCloses?: boolean;
}

/** The demo's window, where Ctrl+Shift+F, Enter and Esc do what `script` says. */
function studioWithFeedback(script: FeedbackScript = {}): FakeStudio {
  const { overlayShows = true, heardPress = 1, dialogOpens = true, escapeCloses = true } = script;
  const { offlineTitle, offlineText } = feedbackText;
  const note = script.note ?? `${offlineTitle.text} ${offlineText.text}`;
  const studio = fakeStudio("Acme");
  const main = () => studio.windows.get("main") ?? { text: "", buttons: new Map() };
  let presses = 0;
  button(studio, "main", `${keys.control}+${keys.shift}+f`, () => {
    presses += 1;
    if (overlayShows && presses >= heardPress)
      main().text = `${feedbackText.dragHint.text} · Enter for the whole window`;
  });
  button(studio, "main", keys.enter, () => {
    if (!dialogOpens) return;
    main().text = `${feedbackText.sendTitle.text} ${note} Cancel Send`;
    studio.elements.set(sendFeedbackDialog, 1);
  });
  button(studio, "main", keys.escape, () => {
    if (escapeCloses) studio.elements.set(sendFeedbackDialog, 0);
  });
  return studio;
}

/**
 * Settings › Connections, whose row says the next of `chips` each time it opens; the last
 * stays.
 */
function studioWithRow(chips: readonly string[]): FakeStudio {
  const studio = fakeStudio("Acme");
  let opened = 0;
  const show = () => {
    const chip = chips[Math.min(opened, chips.length - 1)];
    opened += 1;
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = `${words.connectionsSection}\nPaperclip · Acme ${chip}`;
  };
  button(studio, "main", buttonLabels.settings.text, show);
  button(studio, "main", keys.escape, () => {
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = "Acme";
  });
  return studio;
}

const { welcomeTitle, welcomeLine, recent, demoFolder, demoTag } = basicsText;
const welcome = `${welcomeTitle.text} ${welcomeLine.text} ${recent.text} Acme ~/Documents/${demoFolder.text} ${demoTag.text} ${buttonLabels.openDemo.text}`;

/**
 * The whole step's window: Settings › Connections says Offline while the test Paperclip is out of
 * reach and, when `comesBack`, Connected again once it is back; Close workspace and Open demo
 * switch between Welcome and the demo; the feedback keys answer as in {@link studioWithFeedback}.
 * `openedDemo` keeps how many reachability switches came before each Open demo.
 */
function studioThroughStep(options: { onWelcome?: boolean; comesBack?: boolean } = {}) {
  const { onWelcome = false, comesBack = true } = options;
  const studio = studioWithFeedback();
  const openedDemo: number[] = [];
  const setText = (text: string) => {
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = text;
  };
  if (onWelcome) setText(welcome);
  const reachable = () => studio.reachability.at(-1) ?? true;
  button(studio, "main", buttonLabels.settings.text, () => {
    const chip = comesBack && reachable() ? words.connected : words.offline;
    setText(`${words.connectionsSection}\nPaperclip · Acme ${chip}`);
  });
  button(studio, "main", switcherXpath);
  button(studio, "main", buttonLabels.closeWorkspace.text, () => setText(welcome));
  button(studio, "main", buttonLabels.openDemo.text, () => {
    openedDemo.push(studio.reachability.length);
    setText("Acme");
  });
  const feedbackEscape = studio.windows.get("main")?.buttons.get(keys.escape);
  button(studio, "main", keys.escape, () => {
    feedbackEscape?.();
    if (studio.windows.get("main")?.text.includes(words.connectionsSection)) setText("Acme");
  });
  return { studio, openedDemo };
}

verifies("studio-click-test.feedback-step", () => {
  it("comes after the card steps, before Disconnect, and needs Connect Paperclip", () => {
    // The frozen box's step (HAL-21543) comes between it and Disconnect, as it needs the connection.
    const ids = clickTestSteps.map((step) => step.id);
    const at = ids.indexOf("feedback-offline");
    expect(ids.slice(at - 1, at + 3)).toEqual([
      "card-cannot-run",
      "feedback-offline",
      "feedback-frozen-box",
      "disconnect",
    ]);
    expect(feedbackOffline.needs).toEqual(["connect-paperclip"]);
  });

  describe("the offline note", () => {
    it("passes when Send feedback shows Studio is offline and Esc closes it", async () => {
      const studio = studioWithFeedback();
      await expect(offlineNote(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([`${keys.control}+${keys.shift}+f`, keys.enter, keys.escape]);
    });

    it("presses Ctrl+Shift+F again until the overlay shows, and not once it does", async () => {
      const studio = studioWithFeedback({ heardPress: 3 });
      await expect(offlineNote(studio.context)).resolves.toEqual({ passed: true });
      const shortcut = `${keys.control}+${keys.shift}+f`;
      expect(studio.clicks).toEqual([shortcut, shortcut, shortcut, keys.enter, keys.escape]);
    });

    it("fails as NO_OVERLAY, naming the windows and the shell's refusal, when none shows", async () => {
      const studio = studioWithFeedback({ overlayShows: false });
      studio.windows.set("inbox", { text: "Inbox", buttons: new Map() });
      studio.shellRefusals.set("plugin:feedback|start", "not_focused");
      const outcome = await offlineNote(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_OVERLAY" });
      expect(outcome.note).toContain("windows open: main, inbox");
      expect(outcome.note).toContain("refused it as not_focused");
      expect(studio.shellCalls).toEqual(["show_main_window", "plugin:feedback|start"]);
    });

    it("first brings the main window forward from Inbox, so the shell may take the still", async () => {
      const studio = studioWithFeedback();
      studio.windows.set("ask", { text: "Ask", buttons: new Map() });
      studio.windows.set("inbox", { text: "Inbox", buttons: new Map() });
      await expect(offlineNote(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.shellCalls).toEqual(["show_main_window"]);
      expect(studio.current).toBe("main");
    });

    it("lets go of the still when the shell takes one on the step's own call", async () => {
      const studio = studioWithFeedback({ overlayShows: false });
      const outcome = await offlineNote(studio.context);
      expect(outcome.note).toContain("the shell took a still");
      expect(studio.shellCalls).toEqual(["plugin:feedback|start", "plugin:feedback|end"]);
    });

    it("presses Enter until the dialog shows, then fails as NO_SEND_DIALOG", async () => {
      const studio = studioWithFeedback({ dialogOpens: false });
      await expect(offlineNote(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_SEND_DIALOG",
      });
      expect(studio.clicks.filter((key) => key === keys.enter).length).toBeGreaterThan(1);
    });

    it("fails as NO_OFFLINE_NOTE, with the screen's words, on the not-connected note", async () => {
      const studio = studioWithFeedback({ note: notConnectedNote });
      const outcome = await offlineNote(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_OFFLINE_NOTE" });
      expect(outcome.note).toContain(notConnectedNote);
    });

    it("fails as SEND_DIALOG_STAYED when Esc leaves the dialog open", async () => {
      const studio = studioWithFeedback({ escapeCloses: false });
      await expect(offlineNote(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "SEND_DIALOG_STAYED",
      });
    });
  });

  describe("the wait for the host to find Paperclip gone", () => {
    it("opens Settings › Connections again until the row says Offline", async () => {
      const studio = studioWithRow(["Connected", "Connected", "Offline"]);
      await expect(untilRowSays(studio.context, words.offline)).resolves.toBe(true);
      expect(studio.clicks.filter((key) => key === keys.escape)).toHaveLength(3);
    });

    it("gives up after two minutes of Connected", async () => {
      const studio = studioWithRow(["Connected"]);
      await expect(untilRowSays(studio.context, words.offline)).resolves.toBe(false);
    });
  });

  describe("the whole step", () => {
    it("waits for Offline, reopens the demo, reads the note, then waits for Connected", async () => {
      const { studio, openedDemo } = studioThroughStep();
      await expect(feedbackOffline.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.reachability).toEqual([false, true]);
      // Once after Offline, for the note, and once after Connected, for Disconnect.
      expect(openedDemo).toEqual([1, 2]);
      expect(studio.clicks).toContain(`${keys.control}+${keys.shift}+f`);
    });

    it("fails as NOT_ONLINE_AGAIN when the row stays Offline with Paperclip back", async () => {
      const { studio } = studioThroughStep({ comesBack: false });
      await expect(feedbackOffline.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NOT_ONLINE_AGAIN",
      });
      expect(studio.reachability).toEqual([false, true]);
    });

    it("opens the demo first on Welcome, as after a restart, before Paperclip goes", async () => {
      const { studio, openedDemo } = studioThroughStep({ onWelcome: true });
      await expect(feedbackOffline.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks[0]).toBe(buttonLabels.openDemo.text);
      expect(openedDemo[0]).toBe(0);
    });
  });

  it("makes the test Paperclip reachable again when Settings › Connections can't be opened", async () => {
    const studio = fakeStudio("Acme");
    await expect(feedbackOffline.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NOT_OFFLINE",
    });
    expect(studio.reachability).toEqual([false, true]);
  });
});
