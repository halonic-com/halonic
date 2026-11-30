// @vitest-environment jsdom
import type { SandboxStartResult } from "@halonicjs/app";
import type { SavedChat } from "@halonicjs/ports";
import { createToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentHarnessId } from "../api.ts";
import { buttonNamed, redraw, show, unmount } from "../test-support.tsx";
import { Chat, memorySessions, scriptedHost, sendMessage } from "./try-it-test-support.tsx";

afterEach(() => unmount());

const location = "/acme";
const choice = "Only those under €100";
const savedWithButtons: SavedChat = {
  id: "t-1",
  kind: "agent:acme/sorter",
  title: "Sort this mail",
  lastUsedAt: "2026-11-01T10:00:00.000Z",
  answering: false,
  model: { kind: "assistant" },
  messages: [
    { role: "user", content: "Sort this mail" },
    {
      role: "assistant",
      content: `Shall I go on?\n\`\`\`openui\nroot = Stack([Buttons([Button("${choice}")])])\n\`\`\``,
    },
  ],
};

/** A sandbox check that answers only when the test says. */
function heldCheck() {
  let answer: (result: SandboxStartResult) => void = () => {};
  const check = vi.fn(() => new Promise<SandboxStartResult>((resolve) => (answer = resolve)));
  return {
    check: { check },
    answer: (result: SandboxStartResult) => act(async () => answer(result)),
  };
}

/** Sorter's Try it chat brought back from a saved chat whose reply has a button, check held. */
async function savedChatWhileStarting() {
  const sessions = memorySessions();
  await sessions.save(location, savedWithButtons);
  const script = scriptedHost({ savedChats: { sessions, location } });
  const held = heldCheck();
  const page = await show(
    <ToastStoreProvider store={createToastStore()}>
      <Chat
        host={script.host}
        announce={vi.fn()}
        sandboxStartCheck={held.check}
        chatUi={["buttons"]}
      />
    </ToastStoreProvider>,
  );
  await vi.waitFor(() => expect(buttonNamed(page, choice)).toBeDefined());
  return { ...script, ...held, page };
}

const box = (page: HTMLElement) => page.querySelector("textarea") as HTMLTextAreaElement;
const lastSent = (requests: ReturnType<typeof scriptedHost>["requests"]) =>
  requests.at(-1)?.messages.at(-1)?.content;

verifies("agents.chat.sandbox", () => {
  it("makes a reply's button wait for the check like Send, then sends it once the check passes", async () => {
    const { page, requests, answer } = await savedChatWhileStarting();
    await act(async () => buttonNamed(page, choice)?.click());
    expect(requests).toHaveLength(0);
    expect(buttonNamed(page, "Send")?.getAttribute("aria-busy")).toBe("true");
    await answer({ ok: true });
    expect(requests).toHaveLength(1);
    expect(lastSent(requests)).toBe(choice);
  });

  it("sends nothing from a reply's waiting button when the check refuses", async () => {
    const { page, requests, answer } = await savedChatWhileStarting();
    await act(async () => buttonNamed(page, choice)?.click());
    await answer({ ok: false, reason: "bubblewrap-missing" });
    expect(requests).toHaveLength(0);
  });

  it("keeps a reply's button off while a sent message waits, so the message goes", async () => {
    const { page, requests, answer } = await savedChatWhileStarting();
    await sendMessage(page, "Draft the replies");
    expect(buttonNamed(page, choice)?.getAttribute("aria-disabled")).toBe("true");
    await act(async () => buttonNamed(page, choice)?.click());
    await answer({ ok: true });
    expect(requests).toHaveLength(1);
    expect(lastSent(requests)).toBe("Draft the replies");
    expect(box(page).value).toBe("");
  });

  /** A turn that failed on Halonic's own loop, then the agent moved to Claude Code: check held. */
  async function failedTurnWhileStarting() {
    const script = scriptedHost();
    const held = heldCheck();
    const chat = (harness: AgentHarnessId) => (
      <ToastStoreProvider store={createToastStore()}>
        <Chat
          host={script.host}
          announce={vi.fn()}
          harness={harness}
          sandboxStartCheck={held.check}
        />
      </ToastStoreProvider>
    );
    const page = await show(chat("halonic"));
    await sendMessage(page, "Sort this mail");
    await script.finish(new Error("The model didn't answer."));
    await redraw(chat("claude-code"));
    expect(held.check.check).toHaveBeenCalledOnce();
    return { ...script, ...held, page };
  }

  it("makes Try again wait for the check like Send", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    await act(async () => buttonNamed(page, "Try again")?.click());
    expect(requests).toHaveLength(1);
    expect(buttonNamed(page, "Send")?.getAttribute("aria-busy")).toBe("true");
    await answer({ ok: true });
    expect(requests).toHaveLength(2);
    expect(lastSent(requests)).toBe("Sort this mail");
  });

  it("starts nothing from Try again while a sent message waits, so the message goes", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    await sendMessage(page, "Sort only today's mail");
    await act(async () => buttonNamed(page, "Try again")?.click());
    await answer({ ok: true });
    expect(requests).toHaveLength(2);
    expect(lastSent(requests)).toBe("Sort only today's mail");
    expect(box(page).value).toBe("");
  });
});
