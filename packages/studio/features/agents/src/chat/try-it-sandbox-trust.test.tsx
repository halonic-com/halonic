// @vitest-environment jsdom
import type { SandboxStartResult } from "@halonicjs/app";
import { createToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { buttonNamed, show, unmount } from "../test-support.tsx";
import { Chat, scriptedHost, sendMessage } from "./try-it-test-support.tsx";

afterEach(() => unmount());

/**
 * Sorter's Try it chat on Claude Code in a workspace this computer doesn't trust yet, with the
 * sandbox check and the trust gate each answering only when the test says.
 */
async function untrustedWhileStarting() {
  let trust: (answer: "trusted" | "declined") => void = () => {};
  const gate = vi.fn(() => new Promise<"trusted" | "declined">((resolve) => (trust = resolve)));
  let answerCheck: (result: SandboxStartResult) => void = () => {};
  const check = vi.fn(() => new Promise<SandboxStartResult>((resolve) => (answerCheck = resolve)));
  const script = scriptedHost({ trust: { mayStart: () => false, ask: gate } });
  const page = await show(
    <ToastStoreProvider store={createToastStore()}>
      <Chat host={script.host} announce={vi.fn()} sandboxStartCheck={{ check }} />
    </ToastStoreProvider>,
  );
  return {
    ...script,
    page,
    gate,
    answer: (result: SandboxStartResult) => act(async () => answerCheck(result)),
    trust: (answer: "trusted" | "declined") => act(async () => trust(answer)),
  };
}

const sendBusy = (page: HTMLElement) => buttonNamed(page, "Send")?.getAttribute("aria-busy");

verifies("agents.chat.sandbox", () => {
  it("sends a message that waited for the trust gate once trusted, when the check passed meanwhile", async () => {
    const { page, requests, gate, answer, trust } = await untrustedWhileStarting();
    await sendMessage(page, "Sort this mail");
    expect(gate).toHaveBeenCalledOnce();
    await answer({ ok: true });
    await trust("trusted");
    expect(requests).toHaveLength(1);
    expect(requests[0]?.messages.at(-1)?.content).toBe("Sort this mail");
    expect(sendBusy(page)).not.toBe("true");
  });

  it("brings up the Callout with focus on its first line once trusted, when the check refused meanwhile", async () => {
    const { page, requests, answer, trust } = await untrustedWhileStarting();
    await sendMessage(page, "Sort this mail");
    await answer({ ok: false, reason: "bubblewrap-missing" });
    await trust("trusted");
    expect(requests).toHaveLength(0);
    expect(sendBusy(page)).not.toBe("true");
    expect(document.activeElement?.textContent).toBe(
      "Sorter can't run: the sandbox can't start on this computer.",
    );
  });
});
