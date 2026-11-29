// @vitest-environment jsdom
import { pageOutboxLock } from "@halonicjs/studio-feature-feedback";
import type { OpenedWorkspace } from "@halonicjs/studio-feature-workspace";
import type { AgentConnection, AgentConnections } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MainWindowFeedback } from "./main-window-feedback.ts";
import { startFocusedWindowFeedback, startWindowFeedback } from "./start-window-feedback.ts";

/** Frames the window asked for and hasn't drawn yet; {@link drawFrame} draws them. */
let frames: FrameRequestCallback[] = [];
let stop: (() => void) | undefined;

beforeEach(() => {
  // The test draws the frames itself, so nothing waits on the clock.
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) => frames.push(frame));
});

afterEach(() => {
  stop?.();
  stop = undefined;
  frames = [];
  vi.restoreAllMocks();
});

function drawFrame() {
  const due = frames;
  frames = [];
  for (const frame of due) frame(0);
}

/** Lets the promises the feedback started settle. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** Acme's one Paperclip connection, holding its key, `online` or `offline` as `kind` says. */
function acmeConnection(kind: "online" | "offline" = "online") {
  const listeners = new Set<() => void>();
  const connection = {
    kind,
    list: async () => [
      { id: "board", state: { kind: connection.kind, asOf: "" } } as AgentConnection,
    ],
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    turn(next: "online" | "offline") {
      connection.kind = next;
      for (const listener of listeners) listener();
    },
  };
  return connection;
}

/** The main window's feedback with Acme shown, whose one Paperclip connection holds its key. */
function connectedFeedback(connections = acmeConnection()): MainWindowFeedback {
  return new MainWindowFeedback({
    shown: () => ({
      location: "/work/acme",
      connections: connections as unknown as AgentConnections,
    }),
    subscribeShown: () => () => undefined,
    senderFor: () => ({ send: async () => ({ kind: "not-connected" }) }),
    store: () => Promise.reject(new Error("No waiting feedback in this test.")),
    lock: pageOutboxLock(),
    toasts: { show: () => undefined },
    openTask: () => undefined,
    log: () => undefined,
  });
}

/** The folder Acme as Halonic Inbox or Messenger opened it, whose one connection holds its key. */
function openedAcme(): { location: string; value: OpenedWorkspace } {
  const connections = {
    list: async () => [{ id: "board", state: { kind: "online", asOf: "" } } as AgentConnection],
    subscribe: () => () => undefined,
  };
  const services = { has: () => true, get: () => connections };
  const value = { name: "Acme", workspace: { services } } as unknown as OpenedWorkspace;
  return { location: "/work/acme", value };
}

function pressFeedbackShortcut(): KeyboardEvent {
  const keys = new KeyboardEvent("keydown", {
    code: "KeyF",
    key: "F",
    ctrlKey: true,
    shiftKey: true,
    cancelable: true,
  });
  window.dispatchEvent(keys);
  return keys;
}

verifies("studio.feedback-window", () => {
  it("asks the shell for a capture when Ctrl Shift F is pressed in the window that opened Acme", async () => {
    // The shell says capture isn't available, so no overlay needs drawing.
    const ipc = { invoke: vi.fn(async (_command: string) => Promise.reject("unavailable")) };
    stop = startFocusedWindowFeedback(
      { window },
      {
        ipc,
        platform: "windows",
        toasts: { show: () => undefined },
        opened: openedAcme(),
        openTask: () => undefined,
      },
    );
    await settle();

    const keys = pressFeedbackShortcut();
    drawFrame();
    drawFrame();
    await settle();

    expect(keys.defaultPrevented).toBe(true);
    expect(ipc.invoke).toHaveBeenCalledWith("plugin:feedback|start");
  });
});

verifies("feedback.help-send-feedback", () => {
  it("lets Help and Ctrl K begin a feedback in the main window, once it has drawn twice", async () => {
    // The shell says capture isn't available, so no overlay needs drawing.
    const ipc = { invoke: vi.fn(async (_command: string) => Promise.reject("unavailable")) };
    const feedback = connectedFeedback();
    stop = startWindowFeedback({ window }, ipc, "windows", { show: () => undefined }, feedback);
    await settle();
    expect(feedback.current()).toBe(true);

    feedback.begin();
    drawFrame();
    drawFrame();
    await settle();

    expect(ipc.invoke).toHaveBeenCalledWith("plugin:feedback|start");
  });
});

/** A shell that takes a 200 × 100 still and keeps a 20 × 10 crop of it, its size first. */
function capturingShell() {
  const crop = new Uint8Array(8 + 20 * 10 * 4);
  new DataView(crop.buffer).setUint32(0, 20, true);
  new DataView(crop.buffer).setUint32(4, 10, true);
  return {
    invoke: vi.fn(async (command: string): Promise<unknown> => {
      if (command === "plugin:feedback|start") return { width: 200, height: 100 };
      if (command === "plugin:feedback|crop") return crop.buffer;
      return null;
    }),
  };
}

/** What jsdom lacks for the overlay and the dialog: `<dialog>`'s methods and a working canvas. */
function stubDialogAndCanvas() {
  Object.assign(window, { innerWidth: 100, innerHeight: 50 });
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () =>
      ({
        createImageData: (width: number, height: number) => ({
          data: new Uint8ClampedArray(width * height * 4),
        }),
        putImageData: () => undefined,
        drawImage: () => undefined,
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.stubGlobal("ImageData", class {});
}

verifies("feedback.send-states", () => {
  it("says Studio is offline in the dialog while Acme's connection is, and not once it is online", async () => {
    stubDialogAndCanvas();
    const connection = acmeConnection("offline");
    const feedback = connectedFeedback(connection);
    const ipc = capturingShell();
    stop = startWindowFeedback({ window }, ipc, "windows", { show: () => undefined }, feedback);
    await settle();

    pressFeedbackShortcut();
    // The overlay hears Enter once React has run its effects, which may be after it shows, so
    // Enter is pressed until the shell is asked to select; the first press it hears ends the wait.
    await vi.waitFor(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      expect(ipc.invoke).toHaveBeenCalledWith("plugin:feedback|select", expect.anything());
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain("Studio is offline"));

    connection.turn("online");
    await vi.waitFor(() => expect(document.body.textContent).not.toContain("Studio is offline"));
    expect(document.querySelector("dialog:not([data-feedback-overlay])")).not.toBeNull();
    vi.unstubAllGlobals();
  });
});
