import type { TauriCallbacks, TauriIpc } from "@halonicjs/studio-services";
import type { AppWindowId, SentItems } from "@halonicjs/studio-shell";
import { takeWindowRequest } from "./window-request.ts";

/** The shell's event for a page an app window sends Studio's window (`app_windows.rs`). */
const sentEvent = "open-in-main-window";

/** Studio's own window, the only one the shell sends pages to. */
const studioWindowLabel = "main";

/**
 * Opens a sub-app's own window on the workspace at `workspace` through the shell
 * (`open_app_window`, `shell.rail-entry-window`), or brings it forward. A refusal goes to the
 * console: the menu item has nothing to show it in.
 */
export function openAppWindow(ipc: TauriIpc, id: AppWindowId, workspace: string): void {
  ipc.invoke("open_app_window", { app: id, workspace }).catch((error: unknown) => {
    console.error(`The ${id} window didn't open:`, error);
  });
}

/**
 * Sends a page of another sub-app from an app window to Studio's window (`open_in_main_window`),
 * which opens it and comes forward, or opens when it was closed.
 */
export function openInMainWindow(ipc: TauriIpc, key: string): void {
  ipc.invoke("open_in_main_window", { item: key }).catch((error: unknown) => {
    console.error(`Halonic's window didn't open "${key}":`, error);
  });
}

/**
 * The pages app windows send Studio's window: the one that opened it, which the shell kept until
 * the page took it (`take_window_request`), then each the shell sends while it shows. The kept one
 * is taken once and goes to the listener there is once it comes, so a window drawn again, or the
 * one shown after a switch of workspace, doesn't open it twice.
 */
export function shellSentItems(ipc: TauriIpc & TauriCallbacks): SentItems {
  let taken = false;
  let current: ((key: string) => void) | undefined;
  return {
    subscribe(listener) {
      current = listener;
      if (!taken) {
        taken = true;
        // `takeWindowRequest` never rejects: it says in the console why it has nothing.
        void takeWindowRequest(ipc).then(({ item }) => {
          if (item !== undefined) current?.(item);
        });
      }
      const handler = ipc.transformCallback((message) => {
        const item = itemOf(message);
        if (item !== undefined) listener(item);
      });
      const listening = ipc.invoke("plugin:event|listen", {
        event: sentEvent,
        target: { kind: "Window", label: studioWindowLabel },
        handler,
      });
      listening.catch((error: unknown) => {
        ipc.unregisterCallback(handler);
        console.error("Halonic's window won't hear pages other windows send:", error);
      });
      return () => {
        if (current === listener) current = undefined;
        ipc.unregisterCallback(handler);
        // A refused listen was reported above and has nothing to stop.
        const stop = (eventId: unknown) =>
          ipc.invoke("plugin:event|unlisten", { event: sentEvent, eventId });
        listening
          .then(stop, () => undefined)
          .catch((error: unknown) => {
            console.error("Halonic's window didn't stop hearing sent pages:", error);
          });
      };
    },
  };
}

/** Tauri hands a listener `{ event, id, payload }`, the payload `{ item }`. */
function itemOf(message: unknown): string | undefined {
  if (typeof message !== "object" || message === null) return undefined;
  const payload: unknown = Reflect.get(message, "payload");
  if (typeof payload !== "object" || payload === null) return undefined;
  const item: unknown = Reflect.get(payload, "item");
  return typeof item === "string" && item !== "" ? item : undefined;
}
