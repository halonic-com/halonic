import type { SandboxChoice } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { choiceWith, wsl } from "../test-support/sandbox-choice.ts";
import type { SandboxChoiceHost } from "./sandbox-choice-host.ts";
import { createSandboxChoiceStore } from "./sandbox-choice-store.ts";

/** A host that answers `choice` and saves whatever it is asked to. */
function fakeChoiceHost(choice: SandboxChoice): SandboxChoiceHost {
  return {
    choice: vi.fn(async () => choice),
    settingsChanged: vi.fn(async () => choice),
    save: vi.fn(async (backend) => choiceWith(backend)),
  };
}

verifies("settings.sandbox-onboarding", () => {
  it("opens the first screen once when nothing is saved", async () => {
    const store = createSandboxChoiceStore();
    const host = fakeChoiceHost(choiceWith(null));
    await store.load(host);
    expect(store.snapshot().screen).toBe("choose");
    store.close();
    await store.load(host);
    expect(store.snapshot().screen).toBeNull();
  });

  it("opens the first screen once on this device, not again on the next start", async () => {
    const kept = new Map<string, string>();
    const preferences = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
      subscribe: () => () => undefined,
    };
    const host = fakeChoiceHost(choiceWith(null));
    const first = createSandboxChoiceStore();
    await first.load(host, preferences);
    expect(first.snapshot().screen).toBe("choose");
    const next = createSandboxChoiceStore();
    await next.load(host, preferences);
    expect(next.snapshot().screen).toBeNull();
  });

  it("keeps the device's mark when Check again asks after a failed first ask", async () => {
    const kept = new Map<string, string>([["halonic.sandbox-onboarding.shown", "yes"]]);
    const preferences = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
      subscribe: () => () => undefined,
    };
    const host = fakeChoiceHost(choiceWith(null));
    vi.mocked(host.choice).mockRejectedValueOnce(new Error("The engine isn't answering."));
    const store = createSandboxChoiceStore();
    await store.load(host, preferences);
    await store.load(host);
    expect(store.snapshot()).toMatchObject({ answer: { kind: "answered" }, screen: null });
  });

  it("opens nothing when a choice is saved (O11)", async () => {
    const store = createSandboxChoiceStore();
    await store.load(fakeChoiceHost(choiceWith("srt-wsl", [wsl({ state: "in-use" })])));
    expect(store.snapshot()).toMatchObject({ answer: { kind: "answered" }, screen: null });
  });

  it("says why when the host can't answer (W4)", async () => {
    const store = createSandboxChoiceStore();
    const host = fakeChoiceHost(choiceWith(null));
    vi.mocked(host.choice).mockRejectedValueOnce(new Error("The engine isn't answering."));
    await store.load(host);
    expect(store.snapshot()).toEqual({
      answer: { kind: "unreachable", reason: "The engine isn't answering." },
      screen: null,
    });
  });

  it("keeps only the latest answer when two asks overlap", async () => {
    const store = createSandboxChoiceStore();
    let answerFirst: (choice: SandboxChoice) => void = () => undefined;
    const host = fakeChoiceHost(choiceWith("srt-wsl"));
    vi.mocked(host.choice).mockImplementationOnce(
      () => new Promise((resolve) => (answerFirst = resolve)),
    );
    const first = store.load(host);
    await store.load(host);
    answerFirst(choiceWith(null));
    await first;
    expect(store.snapshot()).toMatchObject({ screen: null });
  });

  it("closes the modal after a save, and keeps it open when the host refuses", async () => {
    const store = createSandboxChoiceStore();
    const host = fakeChoiceHost(choiceWith(null));
    await store.load(host);
    store.open("confirm-none");
    vi.mocked(host.save).mockRejectedValueOnce(new Error("The sandbox setting couldn't be saved."));
    await expect(store.save(host, "none")).rejects.toThrow("couldn't be saved");
    expect(store.snapshot().screen).toBe("confirm-none");
    await store.save(host, "none");
    expect(store.snapshot().screen).toBeNull();
    expect(host.save).toHaveBeenLastCalledWith("none");
  });
});
