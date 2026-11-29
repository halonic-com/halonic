// @vitest-environment jsdom

import type { SandboxChoice } from "@halonicjs/app";
import {
  type BadgeRegistry,
  createBadgeRegistry,
  limitedLookup,
  type WorkspaceContext,
} from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createSandboxFlow, SandboxFlowService } from "../../agent-sandbox/sandbox-flow.ts";
import { AgentSandboxService } from "../../api.ts";
import { settingsFeature } from "../../feature.ts";
import { click } from "../../test-support/controls.ts";
import { fakeModal, restoreModal } from "../../test-support/modal.ts";
import { render, unmountAll } from "../../test-support/render.tsx";
import { choiceWith, wsl } from "../../test-support/sandbox-choice.ts";
import type { SandboxChoiceHost } from "../sandbox-choice-host.ts";
import { SandboxChoiceHostService } from "../sandbox-choice-host.ts";
import { createSandboxChoiceStore, SandboxChoiceStoreService } from "../sandbox-choice-store.ts";
import * as text from "../sandbox-choice-text.ts";
import { rowInSection, SandboxChoiceRow } from "./sandbox-choice-row.tsx";
import { SandboxOnboardingHost } from "./sandbox-onboarding-host.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

interface Window {
  readonly context: WorkspaceContext;
  readonly badges: BadgeRegistry;
  readonly openSettings: ReturnType<typeof vi.fn>;
  readonly setUpRequests: ReturnType<typeof vi.fn>;
}

/** A window's context through the feature's own `wants`; `offered: false` is macOS and Linux. */
function windowWith(choiceHost: SandboxChoiceHost, offered = true): Window {
  const flow = createSandboxFlow();
  const setUpRequests = vi.fn();
  flow.onRequest(setUpRequests);
  const given = new Map<unknown, unknown>([
    [SandboxChoiceHostService, choiceHost],
    [SandboxChoiceStoreService, createSandboxChoiceStore()],
    [SandboxFlowService, flow],
  ]);
  // Only its presence counts here: Studio gives it on Windows alone (D44).
  if (offered) given.set(AgentSandboxService, {});
  const find = (key: unknown) => given.get(key);
  const services = limitedLookup(settingsFeature, { get: find, find });
  const badges = createBadgeRegistry();
  const openSettings = vi.fn();
  const announcer = { announce: vi.fn() };
  const context = { services, badges, openSettings, announcer } as unknown as WorkspaceContext;
  return { context, badges, openSettings, setUpRequests };
}

async function show(window: Window) {
  const view = render(
    <>
      <SandboxOnboardingHost context={window.context} />
      <SandboxChoiceRow context={window.context} />
    </>,
  );
  await act(async () => {});
  return view;
}

function button(view: HTMLElement, label: string): HTMLButtonElement {
  const found = [...view.querySelectorAll("button")].find((one) => one.textContent === label);
  if (found === undefined) throw new Error(`No button ${label} in: ${view.textContent}`);
  return found;
}

/** A host that answers `choice` and saves whatever it is asked to. */
function fakeChoiceHost(choice: SandboxChoice): SandboxChoiceHost {
  return {
    choice: vi.fn(async () => choice),
    settingsChanged: vi.fn(async () => choice),
    save: vi.fn(async (backend) => choiceWith(backend)),
  };
}

verifies("settings.sandbox-onboarding", () => {
  it("opens the modal on first start, and Escape gives focus back (O12)", async () => {
    const before = document.createElement("button");
    document.body.append(before);
    before.focus();
    const view = await show(windowWith(fakeChoiceHost(choiceWith(null))));
    const dialog = view.querySelector<HTMLDialogElement>("dialog[open]");
    expect(dialog?.textContent).toContain(text.TITLE);
    expect(document.activeElement).toBe(dialog?.querySelector("h2"));
    act(() => {
      // What a browser does on Escape in a modal dialog.
      dialog?.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(view.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(before);
    before.remove();
  });

  it("opens as a modal dialog, so the window behind is inert and Tab stays inside", async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    const view = await show(windowWith(fakeChoiceHost(choiceWith(null))));
    const dialog = view.querySelector("dialog[open]");
    // jsdom has no tab order or top layer: showModal() is what makes the browser keep Tab and
    // clicks inside, so the test checks the modal opened through it, not as a plain element.
    expect(showModal).toHaveBeenCalledOnce();
    expect(showModal.mock.contexts[0]).toBe(dialog);
    expect(dialog?.contains(document.activeElement)).toBe(true);
  });

  it("saves Sandbox in WSL, starts its setup and opens Settings", async () => {
    const choiceHost = fakeChoiceHost(choiceWith(null));
    const window = windowWith(choiceHost);
    const view = await show(window);
    await click(button(view, text.SET_UP));
    expect(choiceHost.save).toHaveBeenCalledWith("srt-wsl");
    expect(window.setUpRequests).toHaveBeenCalledOnce();
    expect(window.openSettings).toHaveBeenCalledWith("agent-sandbox");
    expect(view.querySelector("dialog[open]")).toBeNull();
  });

  it("keeps the modal open when the host refuses to save", async () => {
    const choiceHost = fakeChoiceHost(choiceWith(null));
    vi.mocked(choiceHost.save).mockRejectedValueOnce(new Error("refused"));
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const window = windowWith(choiceHost);
    const view = await show(window);
    await click(button(view, text.SET_UP));
    expect(view.querySelector("dialog[open]")).not.toBeNull();
    expect(window.setUpRequests).not.toHaveBeenCalled();
    expect(errors).toHaveBeenCalledWith(new Error("refused"));
    errors.mockRestore();
  });

  it("shows the badge with no tooltip and no modal when a choice is saved (O11, SB5)", async () => {
    const window = windowWith(fakeChoiceHost(choiceWith("srt-wsl", [wsl({ state: "in-use" })])));
    const view = await show(window);
    expect(view.querySelector("dialog[open]")).toBeNull();
    const [badge] = window.badges.list();
    expect(badge).toMatchObject({ label: "Sandbox: on", tone: "success" });
    expect(badge?.tooltip).toBeUndefined();
    badge?.onSelect?.(null);
    expect(window.openSettings).toHaveBeenCalledWith("agent-sandbox");
    expect(view.textContent).toContain("Ready");
    button(view, text.CHANGE);
    button(view, text.TURN_OFF);
  });

  it("shows nothing where Studio doesn't offer the sandbox, as on macOS and Linux", async () => {
    const choiceHost = fakeChoiceHost(choiceWith(null));
    const window = windowWith(choiceHost, false);
    const view = await show(window);
    expect(view.textContent).toBe("");
    expect(window.badges.list()).toEqual([]);
    expect(choiceHost.choice).not.toHaveBeenCalled();
  });

  it("offers Check again when the host can't answer (W4)", async () => {
    const choiceHost = fakeChoiceHost(choiceWith("srt-wsl", [wsl({ state: "in-use" })]));
    vi.mocked(choiceHost.choice).mockRejectedValueOnce(new Error("The engine isn't answering."));
    const view = await show(windowWith(choiceHost));
    expect(view.textContent).toContain("Couldn't check the sandbox: the engine isn't answering.");
    await click(button(view, text.CHECK_AGAIN));
    expect(view.textContent).toContain("Ready");
  });

  it("leaves Set up and the restart to the section's own buttons, with Change in their place", () => {
    const answered = { kind: "answered", choice: choiceWith(null) } as const;
    const setUpOnly = { state: "", tone: "neutral", line: null, checkBusy: false } as const;
    expect(rowInSection({ ...setUpOnly, actions: ["set-up"] }, answered).actions).toEqual([
      "change",
    ]);
    expect(
      rowInSection({ ...setUpOnly, actions: ["restart", "change"] }, answered).actions,
    ).toEqual(["change"]);
    expect(rowInSection({ ...setUpOnly, actions: ["check-again"] }, answered).actions).toEqual([
      "change",
    ]);
    expect(
      rowInSection({ ...setUpOnly, actions: ["check-again"] }, { kind: "checking" }).actions,
    ).toEqual([]);
  });

  it("opens the cards for Change and the confirmation for Turn off", async () => {
    const window = windowWith(fakeChoiceHost(choiceWith("srt-wsl", [wsl({ state: "in-use" })])));
    const view = await show(window);
    await click(button(view, text.TURN_OFF));
    expect(view.querySelector("dialog[open]")?.textContent).toContain(text.CONFIRM_TITLE);
  });
});
