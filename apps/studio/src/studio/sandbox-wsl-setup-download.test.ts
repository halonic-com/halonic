import type { AgentHostTransport } from "@halonicjs/adapter-agent-host-client";
import type { SandboxDownload } from "@halonicjs/studio-feature-settings";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import { AgentHostSandboxFacts } from "./agent-sandbox-host.ts";
import {
  type ShellPartDownload,
  type ShellWslSetup,
  wslSetupOf,
} from "./sandbox-wsl-setup-shell.ts";

/**
 * A shell whose `sandbox_wsl_setup` first sends `steps` on the channel it was given, as Tauri
 * does (`{ message, index }`, then `{ end, index }`), then answers `answer`.
 */
function downloadingShell(steps: unknown[], answer: ShellWslSetup) {
  const callbacks = new Map<number, (message: unknown) => void>();
  const asked: { command: string; args?: Record<string, unknown> }[] = [];
  const ipc = {
    invoke: async (command: string, args?: Record<string, unknown>) => {
      asked.push(args === undefined ? { command } : { command, args });
      if (command === "sandbox_wsl_setup_offered") return true;
      const id = Number(String(args?.["progress"] ?? "").replace("__CHANNEL__:", ""));
      const send = callbacks.get(id);
      for (const [index, message] of steps.entries()) send?.({ message, index });
      send?.({ end: true, index: steps.length });
      return answer;
    },
    transformCallback: (callback: (message: unknown) => void) => {
      const id = callbacks.size + 1;
      callbacks.set(id, callback);
      return id;
    },
    unregisterCallback: (id: number) => {
      callbacks.delete(id);
    },
  };
  return { ipc, asked, callbacks };
}

const noHost: AgentHostTransport = {
  request: async () => {
    throw new Error("no host here");
  },
  stream: async () => {
    throw new Error("no streams here");
  },
};

/** The section's facts over the shell's WSL setup, or with none: the native sandbox's setup. */
function facts(
  wslSetup?: (onProgress?: (download: ShellPartDownload) => void) => Promise<ShellWslSetup>,
) {
  return new AgentHostSandboxFacts(
    noHost,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    false,
    wslSetup,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

verifies("studio.sandbox-wsl-setup-through-shell", () => {
  it("passes a channel and hands on each step of the download, then closes it", async () => {
    const steps = [
      { part: "image", received: 0, size: 80 },
      { part: "image", received: 80, size: 80 },
      { part: "runtime", received: 57, size: 57 },
    ];
    const { ipc, asked, callbacks } = downloadingShell(steps, { outcome: "done" });
    const heard: ShellPartDownload[] = [];

    const setUp = await wslSetupOf(ipc, ipc);
    expect(await setUp?.((download) => heard.push(download))).toEqual({ outcome: "done" });

    expect(asked[1]).toEqual({ command: "sandbox_wsl_setup", args: { progress: "__CHANNEL__:1" } });
    expect(heard).toEqual(steps);
    expect(callbacks.size).toBe(0);
  });

  it("reads a part that couldn't be downloaded", async () => {
    const answer: ShellWslSetup = {
      outcome: "download_failed",
      part: "image",
      details: "the download failed: no route to host",
    };
    const { ipc } = downloadingShell([], answer);
    expect(await (await wslSetupOf(ipc, ipc))?.(() => {})).toEqual(answer);
  });

  it("skips a step it can't read and goes on with the setup", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ipc } = downloadingShell([{ part: "kernel", received: 1, size: 2 }], {
      outcome: "done",
    });
    const heard: ShellPartDownload[] = [];
    expect(await (await wslSetupOf(ipc, ipc))?.((download) => heard.push(download))).toEqual({
      outcome: "done",
    });
    expect(heard).toEqual([]);
  });

  it("ends an offline setup on the failure Callout's Try again, never on Copy details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const section = facts(async () => ({
      outcome: "download_failed",
      part: "image",
      details: "the download failed: no route to host",
    }));
    expect(await section.setUp()).toEqual({
      kind: "setup",
      how: "failed",
      reason: "Halonic couldn't download it. Check your internet connection, then try again.",
    });
  });

  it("tells the section how the download goes, and that the WSL setup downloads", async () => {
    const section = facts(async (onProgress) => {
      onProgress?.({ part: "image", received: 40, size: 80 });
      return { outcome: "done" };
    });
    const heard: SandboxDownload[] = [];
    await section.setUp({ onDownload: (download) => heard.push(download) });
    expect(heard).toEqual([{ received: 40, size: 80 }]);
    expect(section.setupDownloads).toBe(true);
  });

  it("says the native sandbox's setup downloads nothing, so it needs no connection", () => {
    expect(facts().setupDownloads).toBe(false);
  });
});
