import type {
  FeedbackCapture,
  FeedbackStill,
  FeedbackStillSize,
  ScreenAccess,
} from "@halonicjs/app";
import type { TauriCallbacks, TauriIpc } from "./tauri-ipc.ts";

/**
 * The shell's commands for the feedback (`feedback_capture.rs`). Each window's capability grants
 * only its own: Studio's own windows (Studio, Halonic Inbox, Halonic Messenger) `start`, `still`,
 * `select` and `end`, the Send feedback window `crop` and `end`, the not-available window `end` and
 * `withoutScreenshot`, and the Screen Recording explainer `permissionRequest`, `permissionSettings`,
 * `end` and `withoutScreenshot`.
 */
export const feedbackCommands = {
  /**
   * Takes a still of the calling window's own area, only while it is focused; answers its
   * `{ width, height }` in device pixels.
   */
  start: "plugin:feedback|start",
  /**
   * The whole still the calling window's press took, in the still's format, for the box on its
   * overlay; refused as `other_window` or `gone` like `select`.
   */
  still: "plugin:feedback|still",
  /**
   * Keeps the crop of a box of the still the calling window's press took, in its device pixels;
   * refused as `other_window` when another window's press took it.
   */
  select: "plugin:feedback|select",
  /** The Send feedback window's crop, in the still's format; refused as `gone` once dropped. */
  crop: "plugin:feedback|crop",
  /** Ends the feedback: closes every feedback window and keeps nothing. */
  end: "plugin:feedback|end",
  /**
   * The explainer's Continue: asks macOS for Screen Recording, only while the explainer has focus;
   * answers `granted` or `not_granted`, and `granted` elsewhere.
   */
  permissionRequest: "plugin:feedback|permission_request",
  /** Opens Privacy & Security → Screen & System Audio Recording; does nothing elsewhere. */
  permissionSettings: "plugin:feedback|permission_settings",
  /**
   * The small windows' "Send without a screenshot": tells the Studio window whose press was refused
   * to show the dialog without a crop; refused as `gone` once it did, or once that window closed.
   */
  withoutScreenshot: "plugin:feedback|without_screenshot",
} as const;

/** The event the shell sends only the Studio window whose press was refused, with no payload. */
export const withoutScreenshotEvent = "feedback://without-screenshot";

/**
 * What a Studio window's capture needs to hear the shell's events: the IPC's callback table and
 * the window's own label, the only window it listens on.
 */
export interface FeedbackEvents {
  readonly ipc: TauriIpc & TauriCallbacks;
  readonly label: string;
}

/**
 * The desktop app's {@link FeedbackCapture}: each call is one of the shell's
 * {@link feedbackCommands}, and a refusal rejects with the shell's code as is. Given `events`, it
 * hears {@link withoutScreenshotEvent} on that window alone; without, as in the small windows, it
 * hears nothing.
 *
 * @example
 * const capture = tauriFeedbackCapture(ipc, { ipc: channelIpc, label: "main" });
 * const size = await capture.start(); // { width: 1600, height: 1000 }
 */
export function tauriFeedbackCapture(ipc: TauriIpc, events?: FeedbackEvents): FeedbackCapture {
  return {
    start: async () => stillSizeOf(await ipc.invoke(feedbackCommands.start)),
    still: async () => readStill(await ipc.invoke(feedbackCommands.still)),
    select: async (area) => {
      await ipc.invoke(feedbackCommands.select, { area });
    },
    crop: async () => readStill(await ipc.invoke(feedbackCommands.crop)),
    end: async () => {
      await ipc.invoke(feedbackCommands.end);
    },
    requestScreenAccess: async () =>
      screenAccessOf(await ipc.invoke(feedbackCommands.permissionRequest)),
    openScreenSettings: async () => {
      await ipc.invoke(feedbackCommands.permissionSettings);
    },
    sendWithoutScreenshot: async () => {
      await ipc.invoke(feedbackCommands.withoutScreenshot);
    },
    onWithoutScreenshot: (listener) =>
      events === undefined ? () => undefined : listenWithoutScreenshot(events, listener),
  };
}

/**
 * Listens for {@link withoutScreenshotEvent} on the window `events` names only, and ignores what it
 * carries. A refused listen or unlisten is logged. Gives the function that stops it.
 */
function listenWithoutScreenshot(events: FeedbackEvents, listener: () => void): () => void {
  const { ipc, label } = events;
  const handler = ipc.transformCallback(() => listener());
  const listening = ipc.invoke("plugin:event|listen", {
    event: withoutScreenshotEvent,
    target: { kind: "Window", label },
    handler,
  });
  listening.catch((error: unknown) => {
    ipc.unregisterCallback(handler);
    console.error("Send without a screenshot isn't heard:", error);
  });
  return () => {
    ipc.unregisterCallback(handler);
    // A refused listen was logged above and has nothing to stop.
    const stop = (eventId: unknown) =>
      ipc.invoke("plugin:event|unlisten", { event: withoutScreenshotEvent, eventId });
    listening
      .then(stop, () => undefined)
      .catch((error: unknown) => {
        console.error("Send without a screenshot is still heard:", error);
      });
  };
}

/** The shell's answer to `permission_request`; anything but `granted` can't be used yet. */
function screenAccessOf(answer: unknown): ScreenAccess {
  return answer === "granted" ? "granted" : "not_granted";
}

/** The `{ width, height }` the shell answers `start` with, or `undefined` for anything else. */
function stillSizeOf(answer: unknown): FeedbackStillSize | undefined {
  if (typeof answer !== "object" || answer === null) return undefined;
  const { width, height } = answer as Record<string, unknown>;
  if (typeof width !== "number" || typeof height !== "number") return undefined;
  if (!(width > 0 && height > 0)) return undefined;
  return { width, height };
}

/** Width and height, each a little-endian u32, come before the rows. */
const headerBytes = 8;

/**
 * The still in the bytes `plugin:feedback|still` and `crop` answer with: width and height as two
 * little-endian u32s, then `width × height` RGBA pixels. Anything else is refused, so a short
 * answer never draws a torn picture.
 */
export function readStill(answer: unknown): FeedbackStill {
  const bytes = bytesOf(answer);
  if (bytes.byteLength < headerBytes) throw new Error("The still has no size.");
  const header = new DataView(bytes.buffer, bytes.byteOffset, headerBytes);
  const width = header.getUint32(0, true);
  const height = header.getUint32(4, true);
  const rgbaBytes = bytes.byteLength - headerBytes;
  const rgba = new Uint8ClampedArray(bytes.buffer, bytes.byteOffset + headerBytes, rgbaBytes);
  if (width === 0 || height === 0 || rgba.byteLength !== width * height * 4) {
    throw new Error(`The still's ${rgba.byteLength} bytes aren't ${width} × ${height} pixels.`);
  }
  return { width, height, rgba };
}

/**
 * The answer's bytes. Over Tauri's IPC protocol, which the windows' policy allows
 * (`studio.page-ipc`), they come as an `ArrayBuffer`; over its postMessage IPC, which Tauri falls
 * back to when that protocol fails, as a JSON array of numbers (HAL-19757).
 */
function bytesOf(answer: unknown): Uint8Array {
  if (answer instanceof ArrayBuffer) return new Uint8Array(answer);
  if (ArrayBuffer.isView(answer)) {
    return new Uint8Array(answer.buffer, answer.byteOffset, answer.byteLength);
  }
  if (Array.isArray(answer) && answer.every(isByte)) return Uint8Array.from(answer);
  throw new Error("The still isn't bytes.");
}

function isByte(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255;
}
