import { ServiceRegistry } from "@halonicjs/app";
import { FeedbackSettingsService } from "@halonicjs/studio-feature-feedback/api";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { feedbackSettingsOf, provideFeedbackSettings } from "./provide-feedback-settings.ts";

/** A shell whose `shortcut_set` refuses with `refusal`, or saves without one. */
function shell(refusal?: unknown) {
  return {
    invoke: vi.fn(async (_command: string, _args?: Record<string, unknown>) => {
      if (refusal !== undefined) throw refusal;
      return null;
    }),
  };
}

describe("provideFeedbackSettings", () => {
  verifies("studio.feedback-settings", () => {
    it("gives the main window the shell's shortcut_set, with its platform", async () => {
      const services = new ServiceRegistry();
      const ipc = shell();
      provideFeedbackSettings(services, ipc, "main", "macos");

      const host = services.get(FeedbackSettingsService);
      expect(host.platform).toBe("macos");
      expect(await host.setShortcut("Control+Alt+KeyK")).toBe("saved");
      expect(ipc.invoke).toHaveBeenCalledWith("plugin:feedback|shortcut_set", {
        shortcut: "Control+Alt+KeyK",
      });
    });

    it("answers with the refusal the shell names, and throws any other", async () => {
      await expect(feedbackSettingsOf(shell("failed"), "linux").setShortcut("x")).resolves.toBe(
        "failed",
      );
      await expect(feedbackSettingsOf(shell("invalid"), "linux").setShortcut("x")).resolves.toBe(
        "invalid",
      );
      await expect(
        feedbackSettingsOf(shell(new Error("gone")), "linux").setShortcut("x"),
      ).rejects.toThrow("plugin:feedback|shortcut_set refused: Error: gone");
    });

    it("gives none to another window or the served Studio", () => {
      const services = new ServiceRegistry();
      provideFeedbackSettings(services, shell(), "inbox", "linux");
      provideFeedbackSettings(services, undefined, "main", "linux");
      expect(services.has(FeedbackSettingsService)).toBe(false);
    });
  });
});

verifies("studio.feedback-window", () => {
  it("gives Settings › Feedback the main window's waiting count and connection", async () => {
    const services = new ServiceRegistry();
    const connected = { current: () => false, subscribe: () => () => undefined };
    provideFeedbackSettings(services, shell(), "main", "windows", {
      ...connected,
      waiting: async () => 3,
      begin: () => undefined,
    });

    const host = services.get(FeedbackSettingsService);
    expect(await host.waiting?.()).toBe(3);
    expect(host.connected?.current()).toBe(false);
  });
});

verifies("feedback.help-send-feedback", () => {
  it("lets Help and Ctrl K begin a feedback in the main window", () => {
    const services = new ServiceRegistry();
    const begin = vi.fn();
    provideFeedbackSettings(services, shell(), "main", "windows", {
      current: () => true,
      subscribe: () => () => undefined,
      waiting: async () => 0,
      begin,
    });

    services.get(FeedbackSettingsService).start?.();
    expect(begin).toHaveBeenCalledTimes(1);
  });
});
