import type { SandboxBackendId, SandboxBackendStatus } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { sandboxChoiceView } from "../sandbox-choice/sandbox-choice-view.ts";
import { type SandboxFacts, sandboxView } from "./sandbox-state.ts";

const base: SandboxFacts = {
  available: true,
  place: "app",
  check: { state: "needs-setup" },
  running: null,
  outcome: null,
};
const view = (over: Partial<SandboxFacts>) =>
  sandboxView({ ...base, ...over }, new Date(2026, 10, 28, 12, 0));

const backend = (id: SandboxBackendId): SandboxBackendStatus => ({
  id,
  offered: true,
  state: "available",
  reason: null,
  setup: null,
  missing: [],
  limits: [],
  residuals: [],
});
const choice = { active: null, setting: null, backends: [backend("srt-wsl"), backend("srt")] };
const NEEDS_CONNECTION =
  "You're offline. Setting this up downloads the sandbox, so it needs an internet connection.";

verifies("settings.agent-sandbox-setup-download", () => {
  it("shows the download, in megabytes, before the setup itself", () => {
    const v = view({
      running: { verb: "setup", step: "running", download: { received: 12e6, size: 80e6 } },
    });
    expect(v.steps).toEqual([
      { mark: "doing", label: "Downloading the agent sandbox…", note: "12 of 80 MB" },
      { mark: "waiting", label: "Setting up the agent sandbox…" },
    ]);
    expect(v.primary).toMatchObject({ action: "set-up", busy: true });
  });

  it("goes on to the check once the setup is done, whatever the download said", () => {
    const v = view({
      running: { verb: "setup", step: "checking", download: { received: 80e6, size: 80e6 } },
    });
    expect(v.steps.map((step) => step.label)).toEqual([
      "Set up the agent sandbox",
      "Checking the agent sandbox…",
    ]);
  });

  it("ends a failed download on the Callout with Try again", () => {
    const v = view({
      outcome: {
        kind: "setup",
        how: "failed",
        reason: "Halonic couldn't download it. Check your internet connection, then try again.",
      },
    });
    expect(v.callout).toEqual({
      line: "The sandbox isn't set up: Halonic couldn't download it. Check your internet connection, then try again.",
      action: "try-again",
    });
    expect(v.primary).toMatchObject({ action: "set-up", busy: false });
  });

  it("says offline that the setup needs a connection, and still offers it", () => {
    const v = view({ check: { state: "needs-setup", withoutAdmin: true }, offlineSetup: true });
    expect(v.hint).toBe(
      "You're offline. The setup downloads the sandbox, so it needs an internet connection.",
    );
    expect(v.primary).toMatchObject({ action: "set-up", busy: false });
  });

  it("leaves a setup that downloads nothing, such as the native sandbox, as it is offline", () => {
    expect(view({ offlineSetup: false }).hint).toBe("Windows asks for administrator rights once.");
    expect(view({ check: { state: "ready", checkedAt: "2026-11-28T11:00:00Z" } }).hint).toBeNull();
  });

  it("warns on the Sandbox in WSL card offline, and leaves the native card as it is", () => {
    const online = sandboxChoiceView(choice, "win32");
    const offline = sandboxChoiceView(choice, "win32", false);
    expect(online.recommended?.warning).toBeNull();
    expect(offline.recommended).toMatchObject({ id: "srt-wsl", warning: NEEDS_CONNECTION });
    const native = (view: typeof online) => view.options.find((card) => card.id === "srt");
    expect(native(offline)).toEqual(native(online));
    expect(native(offline)?.use).toBe("selectable");
  });
});
