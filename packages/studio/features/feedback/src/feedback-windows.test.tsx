// @vitest-environment jsdom
import { tauriFeedbackCapture } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  type FeedbackWindow,
  type MountedFeedbackWindow,
  mountFeedbackWindow,
  permissionWindowOf,
} from "./feedback-windows.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fakeShell(answer: (command: string) => Promise<unknown> = async () => null) {
  return {
    invoke: vi.fn(async (command: string, _args?: Record<string, unknown>) => answer(command)),
  };
}

let mounted: MountedFeedbackWindow | undefined;
let element: HTMLDivElement;

beforeEach(() => {
  element = document.createElement("div");
  document.body.append(element);
});

afterEach(() => {
  act(() => mounted?.unmount());
  mounted = undefined;
  element.remove();
});

async function mount(window: FeedbackWindow, shell = fakeShell()) {
  await act(async () => {
    mounted = mountFeedbackWindow(element, window, tauriFeedbackCapture(shell));
  });
  return shell;
}

function button(name: string) {
  return [...element.querySelectorAll("button")].find((each) => each.textContent === name);
}

function commands(shell: ReturnType<typeof fakeShell>) {
  return shell.invoke.mock.calls.map(([command]) => command);
}

verifies("feedback.unavailable", () => {
  it("says capture isn't available here, and Not now or Esc closes it", async () => {
    const shell = await mount({ kind: "unavailable" });
    expect(element.textContent).toContain(
      "Studio can't take a screenshot for feedback on this system.",
    );
    const notNow = [...element.querySelectorAll("button")].find(
      (button) => button.textContent === "Not now",
    );
    act(() => notNow?.click());
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    const ends = shell.invoke.mock.calls.filter(([command]) => command === "plugin:feedback|end");
    expect(ends).toHaveLength(2);
    expect(shell.invoke).not.toHaveBeenCalledWith("plugin:feedback|start");
  });

  it("offers Send without a screenshot, which asks the shell for that and nothing else", async () => {
    await expectSendsWithoutScreenshot({ kind: "unavailable" });
  });
});

/**
 * "Send without a screenshot" asks the shell once; when the shell refuses, as `gone` once the
 * window that pressed closed, the window says why in the console and ends the feedback.
 */
async function expectSendsWithoutScreenshot(shown: FeedbackWindow) {
  const shell = await mount(shown);
  await act(async () => button("Send without a screenshot")?.click());
  expect(commands(shell)).toEqual(["plugin:feedback|without_screenshot"]);
  act(() => mounted?.unmount());
  mounted = undefined;
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const refusing = await mount(
      shown,
      fakeShell(async (command) =>
        command === "plugin:feedback|without_screenshot" ? Promise.reject("gone") : null,
      ),
    );
    await act(async () => button("Send without a screenshot")?.click());
    expect(commands(refusing)).toEqual([
      "plugin:feedback|without_screenshot",
      "plugin:feedback|end",
    ]);
    expect(logged).toHaveBeenCalledWith("The feedback can't be sent without a screenshot:", "gone");
  } finally {
    logged.mockRestore();
  }
}

verifies("feedback.permission", () => {
  const firstTime = { kind: "permission", asked: false, shortcut: "⌘⌥F" } as const;

  it("explains Screen Recording with the person's shortcut, and asks nothing until Continue", async () => {
    const shell = await mount(firstTime);
    expect(element.querySelector("h1")?.textContent).toBe("Allow screen capture for feedback");
    expect(element.textContent).toContain(
      "Studio takes one picture when you press ⌘⌥F and keeps only the area you select.",
    );
    expect(element.textContent).toContain("If macOS asks, choose Quit & Reopen.");
    expect(button("Open System Settings")).toBeUndefined();
    expect(commands(shell)).toEqual([]);
  });

  it("after Continue that isn't usable yet, says Studio must restart and offers System Settings", async () => {
    const shell = await mount(
      firstTime,
      fakeShell(async (command) =>
        command === "plugin:feedback|permission_request" ? "not_granted" : null,
      ),
    );
    const restartLine = element.querySelector('[aria-live="polite"]');
    expect(restartLine?.textContent).toBe("");
    await act(async () => button("Continue")?.click());
    expect(commands(shell)).toEqual(["plugin:feedback|permission_request"]);
    expect(element.querySelector('[aria-live="polite"]')).toBe(restartLine);
    expect(restartLine?.textContent).toContain("only after Studio restarts.");
    await act(async () => button("Open System Settings")?.click());
    expect(commands(shell)).toContain("plugin:feedback|permission_settings");
    expect(commands(shell)).not.toContain("plugin:feedback|end");
  });

  it("closes once Continue answers that a still can be taken now", async () => {
    const shell = await mount(
      firstTime,
      fakeShell(async (command) =>
        command === "plugin:feedback|permission_request" ? "granted" : null,
      ),
    );
    await act(async () => button("Continue")?.click());
    expect(commands(shell)).toEqual(["plugin:feedback|permission_request", "plugin:feedback|end"]);
  });

  it("once Continue was used, offers System Settings instead, and Not now or Esc closes", async () => {
    const shell = await mount({ ...firstTime, asked: true });
    expect(button("Continue")).toBeUndefined();
    expect(element.textContent).toContain("only after Studio restarts.");
    act(() => button("Not now")?.click());
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(commands(shell)).toEqual(["plugin:feedback|end", "plugin:feedback|end"]);
  });

  it("offers Send without a screenshot, which asks the shell for that and not macOS", async () => {
    await expectSendsWithoutScreenshot(firstTime);
  });

  it("reads the shell's hint and shortcut from the page, and the defaults without them", () => {
    const handed = {
      __HALONIC_FEEDBACK_PERMISSION__: { asked: true, shortcut: "super+alt+KeyF" },
    };
    expect(permissionWindowOf(handed, "macos")).toEqual({
      kind: "permission",
      asked: true,
      shortcut: "⌘⌥F",
    });
    for (const page of [{}, { __HALONIC_FEEDBACK_PERMISSION__: { asked: "yes", shortcut: 1 } }]) {
      expect(permissionWindowOf(page, "windows")).toEqual({
        kind: "permission",
        asked: false,
        shortcut: "Ctrl+Shift+F",
      });
    }
  });
});
