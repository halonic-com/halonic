import type { PreferenceStore, SandboxBackendId, SandboxChoice } from "@halonicjs/app";
import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";
import type { SandboxChoiceHost } from "./sandbox-choice-host.ts";
import type { SandboxChoiceScreen } from "./ui/sandbox-choice-flow.tsx";

/** The host's answer as the window holds it: still asking, the choice, or why it couldn't answer. */
export type SandboxChoiceAnswer =
  | { readonly kind: "checking" }
  | { readonly kind: "answered"; readonly choice: SandboxChoice }
  | { readonly kind: "unreachable"; readonly reason: string };

/** What the onboarding modal, the header badge and the status row draw from. */
export interface SandboxChoiceSnapshot {
  readonly answer: SandboxChoiceAnswer;
  /** The screen the onboarding modal shows, or `null` while it is closed. */
  readonly screen: SandboxChoiceScreen | null;
}

/**
 * The window's sandbox choice, shared by the first-start modal, the header badge and the row in
 * Settings › Agent sandbox, so all three say the same thing (`settings.sandbox-onboarding`). It
 * only holds what the host answered and which screen is open; it decides nothing about backends.
 */
export interface SandboxChoiceStore {
  snapshot(): SandboxChoiceSnapshot;
  /** Calls `listener` on every change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /**
   * Asks the host for the choice. The first answer with nothing saved opens the modal on S1, once
   * on this device: `preferences` keeps that it showed, so another folder or the next start doesn't
   * open it again, and the person goes on from Settings. A saved choice opens nothing (O11). A
   * failure becomes `unreachable` with its reason, which the row shows with **Check again** (W4).
   * Without `preferences` it keeps the ones an earlier call gave. Never rejects.
   */
  load(host: SandboxChoiceHost, preferences?: PreferenceStore | null): Promise<void>;
  /** Opens the modal on `screen`. */
  open(screen: SandboxChoiceScreen): void;
  /** Closes the modal; the choice stays as it was. */
  close(): void;
  /**
   * Saves `backend` through the host, or removes the choice for `null`, then closes the modal with
   * the host's new answer and returns it. Settings › Agent sandbox's **Change** saves through here
   * too, so the badge and the row follow it. Rejects when the host refuses or can't save; the modal
   * then stays open on the same screen.
   */
  save(host: SandboxChoiceHost, backend: SandboxBackendId | "none" | null): Promise<SandboxChoice>;
}

/** Makes a store that hasn't asked the host yet. */
export function createSandboxChoiceStore(): SandboxChoiceStore {
  let current: SandboxChoiceSnapshot = { answer: { kind: "checking" }, screen: null };
  let offered = false;
  let kept: PreferenceStore | null = null;
  // Only the latest ask may answer: an older one that ends later would show a stale choice.
  let asks = 0;
  const listeners = new Set<() => void>();
  const set = (next: Partial<SandboxChoiceSnapshot>) => {
    current = { ...current, ...next };
    for (const listener of listeners) listener();
  };
  const answered = (choice: SandboxChoice, screen: SandboxChoiceScreen | null) => {
    const shownBefore = kept !== null && kept.getItem(onboardingShownKey) !== null;
    const first = !offered && !shownBefore;
    offered = true;
    const opens = first && choice.setting === null ? "choose" : screen;
    if (opens === "choose" && first) kept?.setItem(onboardingShownKey, "yes");
    set({ answer: { kind: "answered", choice }, screen: opens });
  };

  return {
    snapshot: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load(host, preferences) {
      // **Check again** asks without them; the ones the window gave first still count.
      if (preferences !== undefined) kept = preferences;
      asks += 1;
      const ask = asks;
      set({ answer: { kind: "checking" } });
      try {
        const choice = await host.choice();
        if (ask === asks) answered(choice, current.screen);
      } catch (error) {
        if (ask === asks) set({ answer: { kind: "unreachable", reason: reasonOf(error) } });
      }
    },
    open: (screen) => set({ screen }),
    close: () => set({ screen: null }),
    async save(host, backend) {
      asks += 1;
      const choice = await host.save(backend);
      answered(choice, null);
      return choice;
    },
  };
}

/**
 * `host` with its saves made through `store`, so the badge and the status row follow a pick made
 * elsewhere, such as Settings › Agent sandbox's **Change** (`settings.sandbox-onboarding`).
 */
export function followedChoiceHost(
  host: SandboxChoiceHost,
  store: SandboxChoiceStore,
): SandboxChoiceHost {
  return {
    choice: () => host.choice(),
    settingsChanged: () => host.settingsChanged(),
    save: (backend) => store.save(host, backend),
  };
}

/** Where the device keeps that the first-start modal showed. */
export const onboardingShownKey = "halonic.sandbox-onboarding.shown";

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The window's sandbox choice store; the Settings feature provides it. */
export const SandboxChoiceStoreService: ServiceKey<SandboxChoiceStore> =
  serviceKey<SandboxChoiceStore>("settings.sandbox-choice-store");
