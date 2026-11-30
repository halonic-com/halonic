import type { FeedbackCapture } from "@halonicjs/app";
import type { KeyboardPlatform } from "@halonicjs/studio-shell";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  defaultShortcut,
  heardShortcut,
  shortcutKeys,
  shortcutText,
} from "./settings/shortcut-keys.ts";
import { CapturePermission } from "./unavailable/capture-permission.tsx";
import { CaptureUnavailable } from "./unavailable/capture-unavailable.tsx";

/** A feedback window's page, drawn into its element until it is unmounted. */
export interface MountedFeedbackWindow {
  unmount(): void;
}

/**
 * The feedback windows, by what they show: the window that says capture isn't available here, and
 * the macOS Screen Recording explainer. The selection overlay and the Send feedback dialog aren't
 * windows: they show inside Studio's own window (`startInAppFeedback`).
 */
export type FeedbackWindowKind = "unavailable" | "permission";

/** A feedback window to draw. */
export type FeedbackWindow =
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "permission";
      /** Whether Continue was used before: the shell's hint, never a reason to skip its check. */
      readonly asked: boolean;
      /** The person's current shortcut as a sentence writes it, such as "⌘⌥F". */
      readonly shortcut: string;
    };

/**
 * The explainer's window as the shell opened it: the hint and the saved shortcut it set on the
 * page's global before the page ran (`feedback_permission.rs`). What isn't there, or isn't what
 * the shell sets, counts as never asked and the default shortcut.
 *
 * @example
 * permissionWindowOf(window, "macos"); // { kind: "permission", asked: false, shortcut: "⌘⇧F" }
 */
export function permissionWindowOf(window: object, platform: KeyboardPlatform): FeedbackWindow {
  const state: unknown = Reflect.get(window, "__HALONIC_FEEDBACK_PERMISSION__");
  const handed: { asked?: unknown; shortcut?: unknown } =
    typeof state === "object" && state !== null ? state : {};
  const saved = typeof handed.shortcut === "string" ? handed.shortcut : defaultShortcut;
  const keys = shortcutKeys(heardShortcut(saved), platform);
  return {
    kind: "permission",
    asked: handed.asked === true,
    shortcut: shortcutText(keys, platform),
  };
}

/**
 * Draws a feedback window's page into `element`: the window that says capture isn't available
 * here, or the Screen Recording explainer. It opens no workspace.
 *
 * @example
 * mountFeedbackWindow(root, { kind: "unavailable" }, capture);
 */
export function mountFeedbackWindow(
  element: Element,
  window: FeedbackWindow,
  capture: FeedbackCapture,
): MountedFeedbackWindow {
  const root = createRoot(element);
  root.render(
    <StrictMode>
      {window.kind === "permission" ? (
        <CapturePermission capture={capture} asked={window.asked} shortcut={window.shortcut} />
      ) : (
        <CaptureUnavailable capture={capture} />
      )}
    </StrictMode>,
  );
  return { unmount: () => root.unmount() };
}
