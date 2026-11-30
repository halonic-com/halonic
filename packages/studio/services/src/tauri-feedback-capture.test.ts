import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { FakeShell } from "./fake-shell.test-helper.ts";
import { readStill, tauriFeedbackCapture } from "./tauri-feedback-capture.ts";

function answer(width: number, height: number, pixels: number): Uint8Array {
  const bytes = new Uint8Array(8 + pixels * 4);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, width, true);
  header.setUint32(4, height, true);
  return bytes;
}

verifies("feedback.overlay", () => {
  it("reads the still's size, then its rows, and refuses a torn one", () => {
    const still = readStill(answer(3, 2, 6).buffer);
    expect([still.width, still.height, still.rgba.length]).toEqual([3, 2, 24]);
    expect(readStill(answer(3, 2, 6)).width).toBe(3);
    expect(() => readStill(answer(3, 2, 5))).toThrow("aren't 3 × 2 pixels");
    expect(() => readStill(new Uint8Array(4))).toThrow("no size");
    expect(() => readStill("gone")).toThrow("isn't bytes");
  });

  it("reads the still from a list of bytes, as Tauri's postMessage IPC answers, and refuses a non-byte", () => {
    const listed = Array.from(answer(3, 2, 6));
    expect(readStill(listed).width).toBe(3);
    expect(() => readStill([...listed.slice(0, -1), 256])).toThrow("isn't bytes");
    expect(() => readStill([...listed.slice(0, -1), "1"])).toThrow("isn't bytes");
  });

  it("reads only a view's own bytes, not the rest of its buffer", () => {
    // A 3 × 2 answer is 32 bytes; the 4 bytes on each side of the view belong to something else (#6567).
    const wide = new Uint8Array(40);
    wide.set(answer(3, 2, 6), 4);
    const still = readStill(wide.subarray(4, 36));
    expect([still.width, still.height, still.rgba.byteLength]).toEqual([3, 2, 24]);
  });
});

verifies("feedback.in-app", () => {
  it("calls the shell's feedback command for each call and reads its answer", async () => {
    const invoke = vi.fn(async (command: string) => {
      if (command === "plugin:feedback|start") return { width: 200, height: 100 };
      if (command === "plugin:feedback|still" || command === "plugin:feedback|crop") {
        return answer(3, 2, 6).buffer;
      }
      return null;
    });
    const capture = tauriFeedbackCapture({ invoke });
    expect(await capture.start()).toEqual({ width: 200, height: 100 });
    expect((await capture.still()).width).toBe(3);
    expect((await capture.crop()).height).toBe(2);
    const area = { left: 1, top: 2, width: 16, height: 16 };
    await capture.select(area);
    await capture.end();
    expect(invoke).toHaveBeenCalledWith("plugin:feedback|select", { area });
    expect(invoke).toHaveBeenLastCalledWith("plugin:feedback|end");
  });

  it("gives no size for a start answer it can't use, and rejects with the shell's refusal", async () => {
    for (const unusable of [null, "big", { width: 0, height: 10 }, { width: "1", height: 1 }]) {
      const capture = tauriFeedbackCapture({ invoke: async () => unusable });
      expect(await capture.start()).toBeUndefined();
    }
    const refusing = tauriFeedbackCapture({ invoke: () => Promise.reject("other_window") });
    await expect(refusing.select({ left: 0, top: 0, width: 8, height: 8 })).rejects.toBe(
      "other_window",
    );
  });
});

verifies("feedback.permission", () => {
  it("asks the shell for Screen Recording and opens its settings, and counts only granted as usable", async () => {
    const invoke = vi.fn(async (_command: string) => "granted" as unknown);
    const capture = tauriFeedbackCapture({ invoke });
    expect(await capture.requestScreenAccess()).toBe("granted");
    expect(invoke).toHaveBeenLastCalledWith("plugin:feedback|permission_request");
    await capture.openScreenSettings();
    expect(invoke).toHaveBeenLastCalledWith("plugin:feedback|permission_settings");
    for (const answer of ["not_granted", null, "yes", true]) {
      invoke.mockResolvedValueOnce(answer);
      expect(await capture.requestScreenAccess()).toBe("not_granted");
    }
    invoke.mockRejectedValueOnce("not_focused");
    await expect(capture.requestScreenAccess()).rejects.toBe("not_focused");
  });
});

verifies("feedback.in-app", () => {
  it("asks the shell to send without a screenshot and rejects with its refusal", async () => {
    const invoke = vi.fn(async (_command: string) => null as unknown);
    const capture = tauriFeedbackCapture({ invoke });
    await capture.sendWithoutScreenshot();
    expect(invoke).toHaveBeenLastCalledWith("plugin:feedback|without_screenshot");
    invoke.mockRejectedValueOnce("gone");
    await expect(capture.sendWithoutScreenshot()).rejects.toBe("gone");
  });

  it("hears Send without a screenshot on its own window only, until it stops", async () => {
    const shell = new FakeShell()
      .answer("plugin:event|listen", () => 4)
      .answer("plugin:event|unlisten", () => null);
    const capture = tauriFeedbackCapture(shell, { ipc: shell, label: "inbox" });
    let heard = 0;
    const stop = capture.onWithoutScreenshot(() => {
      heard += 1;
    });
    const listen = shell.callsOf("plugin:event|listen")[0];
    expect(listen?.["event"]).toBe("feedback://without-screenshot");
    expect(listen?.["target"]).toEqual({ kind: "Window", label: "inbox" });
    const channel = `__CHANNEL__:${Number(listen?.["handler"])}`;
    shell.send(channel, { event: "feedback://without-screenshot", id: 4, payload: null });
    expect(heard).toBe(1);
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(shell.registered(channel)).toBe(false);
    expect(shell.callsOf("plugin:event|unlisten")).toEqual([
      { event: "feedback://without-screenshot", eventId: 4 },
    ]);
  });

  it("hears nothing without a window to listen on, as in the small windows", () => {
    const invoke = vi.fn(async (_command: string) => null as unknown);
    const stop = tauriFeedbackCapture({ invoke }).onWithoutScreenshot(() => {
      throw new Error("heard");
    });
    stop();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("logs a refused listen and stops nothing then", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const shell = new FakeShell();
      const stop = tauriFeedbackCapture(shell, { ipc: shell, label: "main" }).onWithoutScreenshot(
        () => undefined,
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(logged).toHaveBeenCalledWith(
        "Send without a screenshot isn't heard:",
        "command plugin:event|listen not allowed",
      );
      stop();
      await Promise.resolve();
      expect(shell.callsOf("plugin:event|unlisten")).toEqual([]);
    } finally {
      logged.mockRestore();
    }
  });

  it("logs a refused unlisten", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const shell = new FakeShell().answer("plugin:event|listen", () => 4);
      const stop = tauriFeedbackCapture(shell, { ipc: shell, label: "main" }).onWithoutScreenshot(
        () => undefined,
      );
      stop();
      await vi.waitFor(() =>
        expect(logged).toHaveBeenCalledWith(
          "Send without a screenshot is still heard:",
          "command plugin:event|unlisten not allowed",
        ),
      );
    } finally {
      logged.mockRestore();
    }
  });
});
