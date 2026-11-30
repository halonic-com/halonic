// @vitest-environment jsdom

import type { ToastMessage } from "@halonicjs/studio-kit";
import { tauriFeedbackCapture } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OutgoingFeedback } from "../send/hand-on.ts";
import type { FeedbackConnection } from "../send/send-notice.tsx";
import {
  type InAppFeedback,
  type InAppFeedbackParts,
  startInAppFeedback,
  stillLifetime,
} from "./in-app-feedback.tsx";
import { details, fakeShell, stubDialogAndCanvas, unstubCanvas } from "./in-app-test-page.spec.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let inApp: InAppFeedback | undefined;
let sent: OutgoingFeedback[] = [];
/** Frames the window asked for and hasn't drawn yet; {@link drawFrame} draws them. */
let frames: FrameRequestCallback[] = [];
let toasts: ToastMessage[] = [];

beforeEach(() => {
  Object.assign(window, { innerWidth: 100, innerHeight: 50 });
  // The test draws the frames itself, so nothing waits on the clock (HAL-19693).
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) => frames.push(frame));
  stubDialogAndCanvas();
});

afterEach(() => {
  act(() => inApp?.stop());
  inApp = undefined;
  sent = [];
  frames = [];
  toasts = [];
  unstubCanvas();
});

function startWith(
  shell: ReturnType<typeof fakeShell>,
  shortcut = "CommandOrControl+Shift+F",
  connected?: () => boolean,
  more: Partial<InAppFeedbackParts> = {},
) {
  inApp = startInAppFeedback({
    capture: tauriFeedbackCapture(shell),
    platform: "windows",
    shortcut: () => shortcut,
    window,
    send: async (feedback) => {
      sent.push(feedback);
      return { kind: "taken" };
    },
    details: () => details,
    toasts: { show: (message) => toasts.push(message) },
    ...(connected === undefined
      ? {}
      : { connected: { current: connected, subscribe: () => () => undefined } }),
    ...more,
  });
}

/** Draws the frames the window asked for, as the screen's next refresh would. */
async function drawFrame() {
  const due = frames;
  frames = [];
  await act(async () => {
    for (const frame of due) frame(0);
  });
}

/**
 * Lets the shell's answers, which are all promises, run out and React show what they bring. A
 * timer runs only once every waiting promise has, so this needs no time limit.
 */
async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

/** A key press on a text field, as when the person types in the composer. */
async function press(init: KeyboardEventInit) {
  const field = document.createElement("textarea");
  document.body.append(field);
  await act(async () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
  });
  field.remove();
}

const ctrlShiftF = { code: "KeyF", key: "F", ctrlKey: true, shiftKey: true };

function overlay() {
  return document.querySelector("[data-feedback-overlay]");
}

/** The Send feedback dialog; the overlay is a <dialog> too, so it is left out. */
function dialog() {
  return document.querySelector<HTMLDialogElement>("dialog:not([data-feedback-overlay])");
}

function ends(shell: ReturnType<typeof fakeShell>) {
  return shell.invoke.mock.calls.filter(([command]) => command === "plugin:feedback|end");
}

function buttonNamed(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  );
  if (found === undefined) throw new Error(`No ${name} button.`);
  return found;
}

/** Presses the shortcut, then Enter on the overlay, and waits for the Send feedback dialog. */
async function selectWholeWindow(shell: ReturnType<typeof fakeShell>) {
  startWith(shell);
  await press(ctrlShiftF);
  await settle();
  expect(overlay()).not.toBeNull();
  await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
  await settle();
  expect(document.body.textContent).toContain("20 × 10");
}

verifies("feedback.in-app", () => {
  it("starts on Ctrl+Shift+F, even in a text field, and shows the overlay in the window", async () => {
    const shell = fakeShell();
    startWith(shell);
    await press(ctrlShiftF);
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
    await settle();
    expect(overlay()).not.toBeNull();
  });

  it("does nothing on Shift+F, Ctrl+F or a held key's repeats", async () => {
    const shell = fakeShell();
    startWith(shell);
    await press({ code: "KeyF", key: "F", shiftKey: true });
    await press({ code: "KeyF", key: "f", ctrlKey: true });
    await press({ ...ctrlShiftF, repeat: true });
    expect(shell.invoke).not.toHaveBeenCalled();
  });

  it("ends the feedback and takes the overlay away on a second press", async () => {
    const shell = fakeShell();
    startWith(shell);
    await press(ctrlShiftF);
    await settle();
    expect(overlay()).not.toBeNull();
    await press(ctrlShiftF);
    expect(overlay()).toBeNull();
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|end");
  });

  it("shows nothing when the shell says capture isn't available", async () => {
    const shell = fakeShell(() => Promise.reject("unavailable"));
    startWith(shell);
    await press(ctrlShiftF);
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
    expect(overlay()).toBeNull();
  });

  it("shows nothing and logs nothing when the shell opened the Screen Recording explainer", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const shell = fakeShell(() => Promise.reject("no_permission"));
      startWith(shell);
      await press(ctrlShiftF);
      expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
      expect(shell.invoke).not.toHaveBeenCalledWith("plugin:feedback|permission_request");
      expect(overlay()).toBeNull();
      expect(logged).not.toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });

  it("takes the overlay away when the shell drops the still, after two minutes", async () => {
    vi.useFakeTimers();
    try {
      const shell = fakeShell();
      startWith(shell);
      await press(ctrlShiftF);
      expect(overlay()).not.toBeNull();
      await act(async () => vi.advanceTimersByTime(stillLifetime - 1));
      expect(overlay()).not.toBeNull();
      await act(async () => vi.advanceTimersByTime(1));
      expect(overlay()).toBeNull();
      expect(stillLifetime).toBe(120_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("hears the default when the saved shortcut holds none of Ctrl, Alt and ⌘", async () => {
    const shell = fakeShell();
    startWith(shell, "Shift+F");
    await press({ code: "KeyF", key: "F", shiftKey: true });
    expect(shell.invoke).not.toHaveBeenCalled();
    await press(ctrlShiftF);
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
  });

  it("uses the saved shortcut", async () => {
    const shell = fakeShell();
    startWith(shell, "control+alt+KeyK");
    await press(ctrlShiftF);
    expect(shell.invoke).not.toHaveBeenCalled();
    await press({ code: "KeyK", key: "k", ctrlKey: true, altKey: true });
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
  });
});

verifies("feedback.send-window", () => {
  it("opens the Send feedback dialog in the same window after a selection", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    expect(overlay()).toBeNull();
    expect(dialog()?.open).toBe(true);
    expect(document.querySelectorAll("[data-feedback-layer]")).toHaveLength(1);
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|crop");
    expect(document.body.textContent).toContain(
      "Goes to Acme apps as a task in Paperclip for Robin, with the app, window, time and Studio version.",
    );
  });

  it.each([
    ["Cancel", () => act(() => buttonNamed("Cancel").click())],
    ["the ✕", () => act(() => buttonNamed("Close Send feedback").click())],
    [
      "Esc",
      () => act(() => void dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }))),
    ],
  ])("closes on %s and ends the feedback", async (_way, close) => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    close();
    expect(dialog()).toBeNull();
    expect(document.querySelector("[data-feedback-layer]")).toBeNull();
    expect(ends(shell)).toHaveLength(1);
  });

  it("sends the feedback, then closes and ends", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    const field = document.querySelector("textarea");
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    act(() => {
      setter?.call(field, "Run list jumps");
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Send is the dialog's submit button; its text also holds the hidden "Sending…".
    await act(async () =>
      document.querySelector<HTMLButtonElement>('dialog button[type="submit"]')?.click(),
    );
    await settle();
    expect(dialog()).toBeNull();
    expect(sent.map((feedback) => feedback.task.title)).toEqual(["Run list jumps"]);
    expect(ends(shell)).toHaveLength(1);
  });

  it("keeps the dialog and its text on another press of the shortcut", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    await press(ctrlShiftF);
    expect(dialog()?.open).toBe(true);
    expect(
      shell.invoke.mock.calls.filter(([command]) => command === "plugin:feedback|start"),
    ).toHaveLength(1);
    expect(ends(shell)).toEqual([]);
  });
});

verifies("feedback.send-states", () => {
  it("says Studio is offline in the dialog while it is, and takes the note away once online", async () => {
    let connection: FeedbackConnection = "offline";
    let changed: () => void = () => undefined;
    const connected = {
      current: () => true,
      subscribe: (listener: () => void) => {
        changed = listener;
        return () => undefined;
      },
    };
    startWith(fakeShell(), undefined, undefined, { connected, connection: () => connection });
    await press(ctrlShiftF);
    await settle();
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
    await settle();
    expect(document.body.textContent).toContain("Studio is offline");

    connection = "online";
    act(() => changed());
    expect(document.body.textContent).not.toContain("Studio is offline");
  });
});

/** Types `text` into the dialog's field as React hears it. */
function typeInDialog(text: string) {
  const field = document.querySelector("textarea");
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(field, text);
    field?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function starts(shell: ReturnType<typeof fakeShell>) {
  return shell.invoke.mock.calls.filter(([command]) => command === "plugin:feedback|start");
}

verifies("feedback.select-again", () => {
  beforeEach(() => {
    document.title = "Runs · Acme · Halonic";
  });
  afterEach(() => {
    document.title = "";
  });

  it("names the window the shortcut was pressed in under the crop", async () => {
    await selectWholeWindow(fakeShell());
    expect(document.querySelector("[data-feedback-size]")?.textContent).toBe(
      "Halonic · Runs · Acme · 20 × 10",
    );
  });

  it("closes the dialog, selects again once it's gone and opens the next with the text", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    typeInDialog("Run list jumps");
    act(() => buttonNamed("Select again").click());
    expect(dialog()).toBeNull();
    // The still is asked for only after the window drew twice without the dialog.
    await drawFrame();
    expect(starts(shell)).toHaveLength(1);
    await drawFrame();
    expect(starts(shell)).toHaveLength(2);
    await settle();
    expect(overlay()).not.toBeNull();
    expect(ends(shell)).toEqual([]);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
    await settle();
    expect(dialog()?.open).toBe(true);
    expect(document.querySelector("textarea")?.value).toBe("Run list jumps");
  });

  it("brings the dialog back with the text when the shell gives no new still", async () => {
    let answers = 0;
    const shell = fakeShell(async () => {
      answers += 1;
      if (answers > 1) throw "busy";
      return { width: 200, height: 100 };
    });
    await selectWholeWindow(shell);
    typeInDialog("Run list jumps");
    act(() => buttonNamed("Select again").click());
    await drawFrame();
    await drawFrame();
    await settle();
    expect(dialog()?.open).toBe(true);
    expect(starts(shell)).toHaveLength(2);
    expect(overlay()).toBeNull();
    expect(document.querySelector("textarea")?.value).toBe("Run list jumps");
    expect(ends(shell)).toEqual([]);
  });
});

function crops(shell: ReturnType<typeof fakeShell>) {
  return shell.invoke.mock.calls.filter(([command]) => command === "plugin:feedback|crop");
}

verifies("feedback.undo-discard", () => {
  it("says Feedback discarded on Cancel with text, and Undo brings back the text and crop", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    typeInDialog("Run list jumps");
    const cropsBefore = crops(shell).length;
    act(() => buttonNamed("Cancel").click());

    expect(dialog()).toBeNull();
    expect(ends(shell)).toHaveLength(1);
    expect(toasts.map((toast) => [toast.title, toast.action?.label])).toEqual([
      ["Feedback discarded", "Undo"],
    ]);

    await act(async () => toasts[0]?.action?.onClick());

    expect(dialog()?.open).toBe(true);
    expect(document.querySelector("textarea")?.value).toBe("Run list jumps");
    expect(document.body.textContent).toContain("20 × 10");
    expect(crops(shell)).toHaveLength(cropsBefore);
  });

  it("closes without a toast when nothing was written", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    act(() => void dialog()?.dispatchEvent(new Event("cancel", { cancelable: true })));

    expect(dialog()).toBeNull();
    expect(toasts).toEqual([]);
  });

  it("leaves a feedback already showing as it is on Undo", async () => {
    const shell = fakeShell();
    await selectWholeWindow(shell);
    typeInDialog("First");
    act(() => buttonNamed("Cancel").click());
    await press(ctrlShiftF);
    await settle();
    expect(overlay()).not.toBeNull();

    await act(async () => toasts[0]?.action?.onClick());

    expect(overlay()).not.toBeNull();
    expect(dialog()).toBeNull();
  });
});

verifies("feedback.connected-only", () => {
  it("lets the shortcut through while Studio isn't connected to Paperclip", async () => {
    const shell = fakeShell();
    let connected = false;
    startWith(shell, "CommandOrControl+Shift+F", () => connected);
    const event = new KeyboardEvent("keydown", { cancelable: true, ...ctrlShiftF });
    await act(async () => window.dispatchEvent(event));

    expect(event.defaultPrevented).toBe(false);
    expect(shell.invoke).not.toHaveBeenCalled();

    connected = true;
    await press(ctrlShiftF);
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
  });
});

verifies("feedback.help-send-feedback", () => {
  it("starts from Help or Ctrl K only once the window has drawn twice, so neither is in the still", async () => {
    const shell = fakeShell();
    startWith(shell);
    act(() => inApp?.start());
    await drawFrame();
    expect(shell.invoke).not.toHaveBeenCalled();
    await drawFrame();
    expect(shell.invoke).toHaveBeenCalledWith("plugin:feedback|start");
    await settle();
    expect(overlay()).not.toBeNull();
    act(() => inApp?.start());
    await drawFrame();
    await drawFrame();
    await settle();
    expect(overlay()).not.toBeNull();
    // The overlay also asks for the whole still (`feedback.overlay`); only `start` takes one.
    expect(starts(shell)).toHaveLength(1);
  });

  it("starts one feedback when picked twice before the window draws", async () => {
    const shell = fakeShell();
    startWith(shell);
    act(() => inApp?.start());
    act(() => inApp?.start());
    await drawFrame();
    await drawFrame();
    await settle();
    // The overlay also asks for the whole still (`feedback.overlay`); only `start` takes one.
    expect(starts(shell)).toHaveLength(1);
  });

  it("starts nothing while Studio isn't connected to Paperclip", async () => {
    const shell = fakeShell();
    startWith(shell, "CommandOrControl+Shift+F", () => false);
    act(() => inApp?.start());
    await drawFrame();
    await drawFrame();
    expect(shell.invoke).not.toHaveBeenCalled();
  });
});
