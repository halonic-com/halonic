import type { TauriCallbacks, TauriIpc } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openAppWindow, openInMainWindow, shellSentItems } from "./app-windows.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

/** The desktop shell as Studio's window sees it: it answers commands and calls back listeners. */
class FakeShell implements TauriIpc, TauriCallbacks {
  readonly calls: { command: string; args: Record<string, unknown> | undefined }[] = [];
  private readonly callbacks = new Map<number, (message: unknown) => void>();
  private nextId = 1;

  private readonly kept: unknown;

  constructor(kept: unknown = null) {
    this.kept = kept;
  }

  async invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
    this.calls.push({ command, args });
    if (command === "take_window_request") return this.kept;
    if (command === "plugin:event|listen") return 7;
    return null;
  }

  transformCallback(callback: (message: unknown) => void): number {
    const id = this.nextId++;
    this.callbacks.set(id, callback);
    return id;
  }

  unregisterCallback(id: number): void {
    this.callbacks.delete(id);
  }

  /** Sends the shell's `open-in-main-window` event to every listener left. */
  send(payload: unknown): void {
    for (const callback of this.callbacks.values()) {
      callback({ event: "open-in-main-window", id: 7, payload });
    }
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

verifies("shell.rail-entry-window", () => {
  describe("openAppWindow and openInMainWindow", () => {
    it("ask the shell for the sub-app's window on the workspace, and to send a page back", () => {
      const shell = new FakeShell();

      openAppWindow(shell, "runs", "/work/acme");
      openInMainWindow(shell, "agent/acme/sorter");

      expect(shell.calls).toEqual([
        { command: "open_app_window", args: { app: "runs", workspace: "/work/acme" } },
        { command: "open_in_main_window", args: { item: "agent/acme/sorter" } },
      ]);
    });

    it("say in the console when the shell refuses", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const refusing: TauriIpc = { invoke: async () => Promise.reject(new Error("unknown_app")) };

      openAppWindow(refusing, "runs", "/work/acme");
      openInMainWindow(refusing, "agent/acme/sorter");
      await settle();

      expect(errors).toHaveBeenCalledTimes(2);
    });
  });

  describe("shellSentItems", () => {
    it("hears the page that opened Studio's window once, then each one sent, until it stops", async () => {
      const shell = new FakeShell({ item: "agent/acme/sorter" });
      const sentItems = shellSentItems(shell);
      const heard: string[] = [];

      const stop = sentItems.subscribe((key) => heard.push(key));
      await settle();
      shell.send({ item: "run/acme/r1" });
      shell.send({ item: "" });
      shell.send({ other: "run/acme/r2" });

      expect(heard).toEqual(["agent/acme/sorter", "run/acme/r1"]);
      expect(shell.calls).toContainEqual({
        command: "plugin:event|listen",
        args: {
          event: "open-in-main-window",
          target: { kind: "Window", label: "main" },
          handler: 1,
        },
      });

      stop();
      await settle();
      shell.send({ item: "run/acme/r3" });
      expect(heard).toHaveLength(2);
      expect(shell.calls).toContainEqual({
        command: "plugin:event|unlisten",
        args: { event: "open-in-main-window", eventId: 7 },
      });

      // The window shown after a switch of workspace doesn't open the kept page again.
      sentItems.subscribe((key) => heard.push(key));
      await settle();
      expect(heard).toHaveLength(2);
      expect(shell.calls.filter((call) => call.command === "take_window_request")).toHaveLength(1);
    });
  });
});
