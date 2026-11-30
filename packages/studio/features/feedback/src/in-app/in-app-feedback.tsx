import type { FeedbackCapture } from "@halonicjs/app";
import type { ToastMessage } from "@halonicjs/studio-kit";
import type { KeyboardPlatform } from "@halonicjs/studio-shell";
import { type ReactNode, StrictMode, useCallback, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FeedbackConnected } from "../api.ts";
import { endFeedback } from "../end-feedback.ts";
import type { StillSize } from "../overlay/drag.ts";
import { FeedbackOverlay } from "../overlay/feedback-overlay.tsx";
import type { StillImage } from "../overlay/still.ts";
import { discardedToast } from "../send/feedback-toast.ts";
import type { FeedbackDetails, SendOutgoing } from "../send/hand-on.ts";
import { noPressedWindow, pressedWindowOf } from "../send/pressed-window.ts";
import {
  type FeedbackDraft,
  SendFeedback,
  type SendFeedbackProps,
} from "../send/send-feedback.tsx";
import type { FeedbackConnection } from "../send/send-notice.tsx";
import { heardShortcut, matchesShortcut } from "../settings/shortcut-keys.ts";

/**
 * How long the shell holds the still for a selection (`STILL_LIFETIME` in `feedback_held.rs`). The
 * overlay closes itself after as long, since a box drawn later would find nothing to crop.
 */
export const stillLifetime = 120_000;

/** What {@link startInAppFeedback} needs of the window it runs in. */
export interface InAppFeedbackParts {
  /**
   * The screen capture; the desktop shell grants its `start`, `select` and `end` to Studio's own
   * windows only (Studio, Halonic Inbox and Halonic Messenger).
   */
  readonly capture: FeedbackCapture;
  /** The platform the shortcut is read for: `CommandOrControl` is ⌘ on macOS. */
  readonly platform: KeyboardPlatform;
  /**
   * The feedback shortcut now, as the shell saves it; read on every key press. One that holds none
   * of Ctrl, Alt and ⌘ counts as the default.
   */
  readonly shortcut: () => string;
  /** The window whose keys start the feedback and whose page shows the overlay and the dialog. */
  readonly window: Window;
  /** Hands a feedback from the Send feedback dialog on to be sent. */
  readonly send: SendOutgoing;
  /** What the Send feedback dialog says and sends; read each time it opens. */
  readonly details: () => FeedbackDetails;
  /** The window's toast region, where "Feedback discarded" shows with its Undo. */
  readonly toasts: { show(message: ToastMessage): unknown };
  /**
   * Whether Studio is connected to Paperclip; the shortcut is heard only while it is
   * (`feedback.connected-only`). Absent counts as connected.
   */
  readonly connected?: FeedbackConnected;
  /**
   * Whether Send sends now or saves the feedback until Studio is online or connected to Paperclip;
   * the dialog says which (`feedback.send-states`). Read when the dialog shows and each time
   * `connected` calls its listeners. Absent counts as online.
   */
  readonly connection?: () => FeedbackConnection;
}

/**
 * Starts the feedback shortcut in Studio's own window (`feedback.in-app`). Only this window hears
 * it, and only while it is focused: nothing is registered system-wide. A press asks the shell to
 * take a still of this window (the capture's `start`) and then shows the see-through selection
 * overlay over the live app; a press while the overlay shows ends the feedback. Once the shell
 * kept the crop of the selected box, the Send feedback dialog shows in this same window; no other
 * window opens (HAL-19528). A press while the dialog shows leaves it as it is, with its text. The
 * shell answers `unavailable` when it showed the window that says capture isn't available: then no
 * overlay shows. The overlay closes itself when the shell drops the still, after
 * {@link stillLifetime}. The dialog's Select again closes it and starts a new selection, whose
 * dialog opens with the text kept (`feedback.select-again`). Cancel, the ✕ or Esc with text written
 * shows "Feedback discarded", whose Undo brings the dialog back with that text and crop
 * (`feedback.undo-discard`). When the shell refused the press with a window that says capture isn't
 * available, or the explainer, and the person chose "Send without a screenshot" there, the dialog
 * shows here without a crop; the window hears that only after its own press was refused, once.
 * While Studio isn't connected to Paperclip the shortcut is let through as if unheard. Gives its {@link InAppFeedback}, whose `start` begins a feedback as the shortcut
 * does, for Help and Ctrl K (`feedback.help-send-feedback`).
 */
export function startInAppFeedback(parts: InAppFeedbackParts): InAppFeedback {
  const { capture, platform, shortcut, window } = parts;
  const flow = feedbackFlow(parts);

  const onKey = (event: KeyboardEvent) => {
    if (event.repeat || !matchesShortcut(heardShortcut(shortcut()), event, platform)) return;
    if (parts.connected?.current() === false) return;
    event.preventDefault();
    event.stopPropagation();
    if (flow.layer.showing() === "dialog") return;
    if (flow.layer.showing() === "overlay") {
      flow.layer.close();
      endFeedback(capture);
      return;
    }
    if (flow.starting()) return;
    flow.begin("", () => undefined);
  };

  // The menu or the palette that asked closes as the pick runs, so the still is taken once it's
  // off the screen. A feedback already showing or starting stays as it is.
  const start = () => {
    if (parts.connected?.current() === false) return;
    if (flow.layer.showing() !== undefined || flow.starting()) return;
    flow.beginOnceDrawn("", () => undefined);
  };

  // Heard first, so the composer or a find bar never takes the keys.
  window.addEventListener("keydown", onKey, true);
  return {
    start,
    stop: () => {
      window.removeEventListener("keydown", onKey, true);
      flow.stopHearing();
      flow.layer.close();
    },
  };
}

/** The feedback in Studio's own window, as {@link startInAppFeedback} gives it. */
export interface InAppFeedback {
  /**
   * Begins a feedback as the shortcut does, once the window has drawn twice, so the Help menu or
   * the Ctrl K palette that asked isn't in the still. Does nothing while Studio isn't connected to
   * Paperclip, or while a feedback shows or starts.
   */
  start(): void;
  /** Stops hearing the shortcut and takes away the feedback showing. */
  stop(): void;
}

/**
 * The window's feedback from a still to the dialog: `begin` asks the shell for a still and shows
 * the overlay, whose selection shows the dialog with `text` in its field; `refused` runs when no
 * still comes. The dialog's Select again begins anew with its text. After a press the shell refused
 * with a small window, it hears that window's "Send without a screenshot", until it is heard or the
 * next press.
 */
function feedbackFlow(parts: InAppFeedbackParts) {
  const { capture, window } = parts;
  const layer = feedbackLayer(window);
  let starting = false;
  // The window as it was at the press, before the overlay or the dialog showed.
  let pressed = noPressedWindow;

  const showDialog = (text: string, crop?: StillImage, withoutScreenshot = false) => {
    layer.show(
      <WindowSendFeedback
        parts={parts}
        capture={capture}
        send={parts.send}
        details={parts.details()}
        pressed={pressed}
        initialText={text}
        {...(crop === undefined ? {} : { initialCrop: crop })}
        {...(withoutScreenshot ? { withoutScreenshot } : { selectAgain })}
        onDiscarded={(draft) =>
          parts.toasts.show(discardedToast(() => undo(draft, withoutScreenshot)))
        }
        onClose={layer.close}
      />,
      "dialog",
    );
  };

  // Undo while another feedback shows, or starts, would take that one away, so it does nothing.
  const undo = (draft: FeedbackDraft, withoutScreenshot: boolean) => {
    if (layer.showing() === undefined && !starting) {
      showDialog(draft.text, draft.crop ?? undefined, withoutScreenshot);
    }
  };

  // Set only while this window's own press was refused with a small window: the event counts then
  // alone, and once. Any other window's press, or none, leaves it unset (HAL-22275).
  let hearing: (() => void) | undefined;
  const stopHearing = () => {
    hearing?.();
    hearing = undefined;
  };
  const hearWithoutScreenshot = () => {
    stopHearing();
    hearing = capture.onWithoutScreenshot(() => {
      if (hearing === undefined) return;
      stopHearing();
      if (layer.showing() === undefined && !starting) showDialog("", undefined, true);
    });
  };

  const begin = (text: string, refused: () => void) => {
    starting = true;
    stopHearing();
    askStill(capture)
      .then((still) => {
        if (still === "window-shown") {
          pressed = pressedWindowOf(window.document.title);
          hearWithoutScreenshot();
          return refused();
        }
        if (still === undefined) return refused();
        pressed = pressedWindowOf(window.document.title);
        const onSelected = () => showDialog(text);
        const overlay = (
          <FeedbackOverlay {...{ capture, still, onSelected }} onClose={layer.close} />
        );
        layer.show(overlay, "overlay");
      })
      .finally(() => {
        starting = false;
      });
  };

  // The still is the screen under the window, so it is taken only once the dialog is off it. When
  // the shell gives none, the dialog comes back with the text. A capture that failed dropped the
  // crop, so the dialog then says it couldn't load the screenshot and offers to send the text alone.
  function selectAgain(text: string) {
    layer.close();
    beginOnceDrawn(text, () => showDialog(text));
  }

  // Starting from now, so a press before the still is asked for starts no second one.
  function beginOnceDrawn(text: string, refused: () => void) {
    starting = true;
    afterRepaint(window, () => begin(text, refused));
  }

  return { layer, begin, beginOnceDrawn, stopHearing, starting: () => starting };
}

/** The Send feedback dialog, saying how Send goes as the window's connection changes. */
function WindowSendFeedback({
  parts,
  ...props
}: Omit<SendFeedbackProps, "connection"> & { readonly parts: InAppFeedbackParts }) {
  const subscribe = useCallback(
    (listener: () => void) => parts.connected?.subscribe(listener) ?? (() => undefined),
    [parts],
  );
  const current = useCallback(() => parts.connection?.() ?? "online", [parts]);
  return <SendFeedback {...props} connection={useSyncExternalStore(subscribe, current)} />;
}

/**
 * The still's size the shell answers `start` with, `window-shown` when it refused as `unavailable`
 * once it showed the window that says capture isn't available, or as `no_permission` once it
 * showed the Screen Recording explainer, or `undefined` when it gives none. It refuses as `busy`
 * while a still is being taken; anything else is logged.
 */
async function askStill(capture: FeedbackCapture): Promise<StillSize | "window-shown" | undefined> {
  try {
    return await capture.start();
  } catch (refusal) {
    if (windowRefusals.has(refusal)) return "window-shown";
    if (!quietRefusals.has(refusal)) {
      console.error("The feedback didn't start:", refusal);
    }
    return undefined;
  }
}

/** The refusals of `start` the shell showed a small window for, which offers to send without one. */
const windowRefusals: ReadonlySet<unknown> = new Set(["unavailable", "no_permission"]);

/** The refusals of `start` that need nothing shown. */
const quietRefusals: ReadonlySet<unknown> = new Set(["busy"]);

/** Runs `then` once the window has drawn twice, so what was just taken away is off the screen. */
function afterRepaint(window: Window, then: () => void) {
  window.requestAnimationFrame(() => window.requestAnimationFrame(then));
}

/** What the feedback shows in the window: the selection overlay, then the Send feedback dialog. */
type Showing = "overlay" | "dialog";

/**
 * The window's one feedback layer, at the end of its page. Showing a page takes away the one
 * before; the overlay takes itself away after {@link stillLifetime}, when the shell drops the still.
 */
function feedbackLayer(window: Window) {
  let shown:
    | {
        readonly root: Root;
        readonly element: HTMLElement;
        readonly showing: Showing;
        readonly expiry?: ReturnType<typeof setTimeout>;
      }
    | undefined;

  const close = () => {
    const closing = shown;
    shown = undefined;
    if (closing === undefined) return;
    clearTimeout(closing.expiry);
    closing.root.unmount();
    closing.element.remove();
  };

  const show = (page: ReactNode, showing: Showing) => {
    close();
    const element = window.document.createElement("div");
    element.dataset["feedbackLayer"] = "";
    window.document.body.append(element);
    const root = createRoot(element);
    const expiry = showing === "overlay" ? setTimeout(close, stillLifetime) : undefined;
    shown = { root, element, showing, ...(expiry === undefined ? {} : { expiry }) };
    root.render(<StrictMode>{page}</StrictMode>);
  };

  return { show, close, showing: (): Showing | undefined => shown?.showing };
}
