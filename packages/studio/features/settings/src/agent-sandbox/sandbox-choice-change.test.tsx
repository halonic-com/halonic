// @vitest-environment jsdom
import type { SandboxBackendId, SandboxBackendStatus, SandboxChoice } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentSandboxHost, SandboxChoiceHost } from "../api.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentSandboxHostView } from "./agent-sandbox-section.tsx";
import { SandboxChoiceChange } from "./sandbox-choice-change.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
  vi.restoreAllMocks();
});

const backend = (
  id: SandboxBackendId,
  over: Partial<SandboxBackendStatus> = {},
): SandboxBackendStatus => ({
  id,
  offered: true,
  state: "available",
  reason: null,
  setup: null,
  missing: [],
  limits: [],
  residuals: [],
  ...over,
});

/** A Windows PC whose srt trust check is `srt`; WSL is in use. */
const windowsChoice = (srt: Partial<SandboxBackendStatus> = {}): SandboxChoice => ({
  active: "srt-wsl",
  setting: { backend: "srt-wsl", chosenAt: "2026-11-01T09:00:00.000Z" },
  backends: [backend("srt-wsl", { state: "in-use" }), backend("srt", srt)],
});

function fakeHost(choice: SandboxChoice, over: Partial<SandboxChoiceHost> = {}) {
  const save = vi.fn(async (_backend: SandboxBackendId | "none" | null) => choice);
  const host: SandboxChoiceHost = {
    choice: async () => choice,
    settingsChanged: async () => choice,
    save,
    ...over,
  };
  return { host, save };
}

/** Presses the button whose text or name holds `label`, and lets the host's answers land. */
async function press(root: HTMLElement, label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (one) => one.textContent?.includes(label) || one.getAttribute("aria-label")?.includes(label),
  );
  if (button === undefined) throw new Error(`no button ${label} in ${root.textContent}`);
  await act(async () => button.click());
}

function radio(value: SandboxBackendId): HTMLInputElement {
  const found = document.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`);
  if (found === null) throw new Error(`no radio ${value}`);
  return found;
}

function view(host: SandboxChoiceHost, onChanged = () => {}): HTMLElement {
  return render(<SandboxChoiceChange host={host} platform="win32" onChanged={onChanged} />);
}

verifies("settings.sandbox-choice-in-settings", () => {
  it("opens S1 over the window with no step, and Other options lists Sandbox for Windows (Experimental)", async () => {
    const { host } = fakeHost(windowsChoice());
    const root = view(host);
    await press(root, "Change");
    const layer = document.querySelector("dialog");
    expect(layer?.hasAttribute("open")).toBe(true);
    expect(layer?.querySelector('[data-testid="sandbox-halo"]')).not.toBeNull();
    expect(layer?.textContent).not.toContain("Step 2 of 3");
    await press(root, "Other options");
    const option = radio("srt").closest("label");
    expect(option?.textContent).toContain("Sandbox for Windows");
    expect(option?.textContent).toContain("Experimental");
  });

  it("names the dialog with the title of the card on screen, on S1 and on Other options", async () => {
    const { host } = fakeHost(windowsChoice());
    const root = view(host);
    await press(root, "Change");
    const layer = document.querySelector("dialog");
    const name = () => {
      const id = layer?.getAttribute("aria-labelledby") ?? "";
      return document.getElementById(id)?.textContent;
    };
    expect(layer?.hasAttribute("aria-label")).toBe(false);
    expect(name()).toBe("Keep agents inside your project");
    expect(name()).toBe(layer?.querySelector("h2")?.textContent);
    await press(root, "Other options");
    expect(name()).toBe("Choose a sandbox");
    expect(name()).toBe(layer?.querySelector("h2")?.textContent);
  });

  it("saves srt once its trust check passed, closes and checks the sandbox again", async () => {
    const { host, save } = fakeHost(windowsChoice());
    const onChanged = vi.fn();
    const root = view(host, onChanged);
    await press(root, "Change");
    await press(root, "Other options");
    await act(async () => radio("srt").click());
    await press(root, "Set up Sandbox for Windows");
    expect(save).toHaveBeenCalledWith("srt");
    expect(onChanged).toHaveBeenCalledOnce();
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("shows Sandbox for Windows unavailable, saying why, when its trust check failed", async () => {
    const { host } = fakeHost(windowsChoice({ state: "check-failed" }));
    const root = view(host);
    await press(root, "Change");
    await press(root, "Other options");
    expect(radio("srt").disabled || radio("srt").getAttribute("aria-disabled") === "true").toBe(
      true,
    );
    expect(radio("srt").closest("label")?.parentElement?.textContent).toContain(
      "safety test didn't pass",
    );
  });

  it("closes on its ✕ without saving anything", async () => {
    const { host, save } = fakeHost(windowsChoice());
    const root = view(host);
    await press(root, "Change");
    await press(root, "Close Keep agents inside your project");
    expect(document.querySelector("dialog")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("says why under Change when the host refuses the pick", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const choice = windowsChoice();
    const { host } = fakeHost(choice, {
      save: async () => {
        throw new Error("srt failed its trust check");
      },
    });
    const onChanged = vi.fn();
    const root = view(host, onChanged);
    await press(root, "Change");
    await press(root, "Other options");
    await act(async () => radio("srt").click());
    await press(root, "Set up Sandbox for Windows");
    expect(root.textContent).toContain("Couldn't change the sandbox: srt failed its trust check.");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("says it couldn't check this computer when the host can't be asked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { host } = fakeHost(windowsChoice(), {
      choice: async () => {
        throw new Error("agent host is not running");
      },
    });
    const root = view(host);
    await press(root, "Change");
    expect(document.querySelector("dialog")?.textContent).toContain(
      "We couldn't check this computer.",
    );
  });

  it("shows Change in the desktop app's section, and none in served Studio", async () => {
    const { host } = fakeHost(windowsChoice());
    const sandbox: AgentSandboxHost = {
      available: true,
      check: async () => ({ state: "needs-setup" }),
      running: async () => null,
      setUp: async () => null,
      remove: async () => null,
      follow: async () => null,
    };
    const section = (place: "app" | "served") => (
      <AgentSandboxHostView
        host={sandbox}
        place={place}
        announce={() => {}}
        choice={{ host, platform: "win32" }}
      />
    );
    const app = render(section("app"));
    await act(async () => {});
    expect([...app.querySelectorAll("button")].map((one) => one.textContent)).toContain("Change");
    unmountAll();
    const served = render(section("served"));
    await act(async () => {});
    expect([...served.querySelectorAll("button")].map((one) => one.textContent)).not.toContain(
      "Change",
    );
  });
});
