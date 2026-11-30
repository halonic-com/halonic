// @vitest-environment jsdom

import type { FeedbackCapture } from "@halonicjs/app";
import type { ToastMessage } from "@halonicjs/studio-kit";
import { tauriFeedbackCapture } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { OutgoingFeedback, SendAnswer } from "../send/hand-on.ts";
import { type InAppFeedback, startInAppFeedback } from "./in-app-feedback.tsx";
import { details, fakeShell, stubDialogAndCanvas, unstubCanvas } from "./in-app-test-page.spec.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let inApp: InAppFeedback | undefined;
let sent: OutgoingFeedback[] = [];
let toasts: ToastMessage[] = [];
let answer: SendAnswer = { kind: "taken" };

beforeEach(() => {
  stubDialogAndCanvas();
  document.title = "Runs · Acme · Halonic";
});

afterEach(() => {
  act(() => inApp?.stop());
  inApp = undefined;
  sent = [];
  toasts = [];
  answer = { kind: "taken" };
  document.title = "";
  unstubCanvas();
});

/**
 * A capture whose shell answers `start` as `start` does, and whose "Send without a screenshot"
 * event the test sends with `heard.send`.
 */
function captureWith(start: () => Promise<unknown>) {
  const shell = fakeShell(start);
  const heard = {
    listeners: [] as (() => void)[],
    stops: 0,
    send: () => act(() => heard.listeners.at(-1)?.()),
  };
  const capture: FeedbackCapture = {
    ...tauriFeedbackCapture(shell),
    onWithoutScreenshot: (listener) => {
      heard.listeners.push(listener);
      return () => {
        heard.stops += 1;
      };
    },
  };
  return { shell, heard, capture };
}

function startWith(capture: FeedbackCapture) {
  inApp = startInAppFeedback({
    capture,
    platform: "windows",
    shortcut: () => "CommandOrControl+Shift+F",
    window,
    send: async (feedback) => {
      sent.push(feedback);
      return answer;
    },
    details: () => details,
    toasts: { show: (message) => toasts.push(message) },
  });
}

async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

async function pressShortcut() {
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", { code: "KeyF", key: "F", ctrlKey: true, shiftKey: true }),
    );
  });
  await settle();
}

function dialog() {
  return document.querySelector<HTMLDialogElement>("dialog:not([data-feedback-overlay])");
}

function buttonNamed(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((button) => button.textContent === name);
}

function typeInDialog(text: string) {
  const field = document.querySelector("textarea");
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(field, text);
    field?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function commands(shell: ReturnType<typeof fakeShell>) {
  return shell.invoke.mock.calls.map(([command]) => command);
}

verifies("feedback.in-app", () => {
  for (const refusal of ["unavailable", "no_permission"]) {
    it(`after a press refused as ${refusal}, shows the dialog without a crop and sends the text alone`, async () => {
      const { shell, heard, capture } = captureWith(() => Promise.reject(refusal));
      startWith(capture);
      await pressShortcut();
      expect(dialog()).toBeNull();
      expect(heard.listeners).toHaveLength(1);
      heard.send();
      await settle();
      expect(dialog()?.open).toBe(true);
      expect(heard.stops).toBe(1);
      expect(document.querySelector("[data-feedback-crop]")).toBeNull();
      expect(document.querySelector("[data-feedback-pressed]")?.textContent).toBe(
        "Halonic · Runs · Acme",
      );
      expect(document.body.textContent).not.toContain("Couldn't load the screenshot.");
      expect(buttonNamed("Select again")).toBeUndefined();
      expect(commands(shell)).not.toContain("plugin:feedback|crop");
      typeInDialog("Run list jumps");
      // Send is the dialog's submit button; its text also holds the hidden "Sending…".
      await act(async () =>
        document.querySelector<HTMLButtonElement>('dialog button[type="submit"]')?.click(),
      );
      await settle();
      expect(sent).toHaveLength(1);
      expect(sent[0]?.png).toBeNull();
      expect(sent[0]?.task.screenshot).toBeNull();
      expect(dialog()).toBeNull();
    });
  }

  it("leaves the screenshot out of a refusal of the text alone", async () => {
    answer = { kind: "refused", reason: "Project not found." };
    const { heard, capture } = captureWith(() => Promise.reject("unavailable"));
    startWith(capture);
    await pressShortcut();
    heard.send();
    await settle();
    typeInDialog("Run list jumps");
    await act(async () =>
      document.querySelector<HTMLButtonElement>('dialog button[type="submit"]')?.click(),
    );
    await settle();
    expect(dialog()?.textContent).toContain(
      "Paperclip said: Project not found. Your text is still here.",
    );
    expect(dialog()?.textContent).not.toContain("screenshot are still here");
  });

  it("hears the event only after its own press was refused with a small window", async () => {
    for (const start of [async () => ({ width: 200, height: 100 }), () => Promise.reject("busy")]) {
      const { heard, capture } = captureWith(start);
      startWith(capture);
      await pressShortcut();
      expect(heard.listeners).toEqual([]);
      act(() => inApp?.stop());
    }
  });

  it("shows the dialog once, and stops hearing at the next press or when stopped", async () => {
    const { heard, capture } = captureWith(() => Promise.reject("unavailable"));
    startWith(capture);
    await pressShortcut();
    heard.send();
    await settle();
    act(() => buttonNamed("Cancel")?.click());
    heard.send();
    await settle();
    expect(dialog()).toBeNull();
    await pressShortcut();
    expect(heard.listeners).toHaveLength(2);
    await pressShortcut();
    expect(heard.stops).toBe(2);
    expect(heard.listeners).toHaveLength(3);
    act(() => inApp?.stop());
    expect(heard.stops).toBe(3);
  });

  it("brings the dialog back without a crop after Undo", async () => {
    const { heard, capture } = captureWith(() => Promise.reject("no_permission"));
    startWith(capture);
    await pressShortcut();
    heard.send();
    await settle();
    typeInDialog("Run list jumps");
    act(() => buttonNamed("Cancel")?.click());
    expect(dialog()).toBeNull();
    act(() => toasts[0]?.action?.onClick());
    await settle();
    expect(dialog()?.open).toBe(true);
    expect(document.querySelector("textarea")?.value).toBe("Run list jumps");
    expect(document.querySelector("[data-feedback-crop]")).toBeNull();
  });
});
