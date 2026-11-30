// @vitest-environment jsdom
import type { SandboxStartCheck, SandboxStartResult } from "@halonicjs/app";
import type { SavedChat } from "@halonicjs/ports";
import { createToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentHarnessId } from "../api.ts";
import type { HarnessStrip } from "../configuration/harness-strip.ts";
import { buttonNamed, redraw, show, unmount } from "../test-support.tsx";
import { TryItChatView } from "./try-it-chat.tsx";
import type { TryItChat } from "./try-it-session.ts";
import { Chat, memorySessions, scriptedHost, sendMessage, sorter } from "./try-it-test-support.tsx";
import { useTryItChat } from "./use-try-it-chat.tsx";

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

  it("gives a reply's buttons the waiting line under the box as their reason while a press waits", async () => {
    const { page, answer } = await savedChatWhileStarting();
    const reasonOf = () => {
      const id = buttonNamed(page, choice)?.getAttribute("aria-describedby");
      return page.querySelector(`[id="${id}"]`);
    };
    await act(async () => buttonNamed(page, choice)?.click());
    expect(buttonNamed(page, choice)?.getAttribute("aria-disabled")).toBe("true");
    // The WaitingLine's status region, empty for its first 2 seconds, then "Getting runs ready…".
    expect(reasonOf()?.querySelector('[role="status"]')).not.toBeNull();
    expect(reasonOf()?.contains(page.querySelector("textarea"))).toBe(false);
    await answer({ ok: false, reason: "bubblewrap-missing" });
    expect(reasonOf()?.textContent).toBe("A button sends its words as your message.");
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

  /**
   * A turn that failed on Halonic's own loop, then the agent moved to Claude Code, whose check is
   * held and whose strip is `harnessStrip`.
   */
  async function failedTurnWhileStarting(harnessStrip: HarnessStrip | null = null) {
    const script = scriptedHost();
    const held = heldCheck();
    const chat = (harness: AgentHarnessId) => (
      <ToastStoreProvider store={createToastStore()}>
        <Chat
          host={script.host}
          announce={vi.fn()}
          harness={harness}
          harnessStrip={harness === "halonic" ? null : harnessStrip}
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

  it("keeps Try again in its place, waiting on the Callout's first line, when the check refuses", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    buttonNamed(page, "Try again")?.focus();
    await answer(refused);
    const again = buttonNamed(page, "Try again") as HTMLButtonElement;
    expect(document.activeElement).toBe(again);
    expect(again.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(again.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      cantRun,
    );
    await act(async () => again.click());
    expect(requests).toHaveLength(1);
  });

  it("doesn't offer Try again while the check refuses under a held message", async () => {
    const { page, answer } = await failedTurnWhileStarting();
    await sendMessage(page, key);
    await answer(refused);
    expect(page.textContent).toContain("Send anyway");
    expect(page.textContent).not.toContain(cantRun);
    expect(buttonNamed(page, "Try again")).toBeUndefined();
  });

  it("doesn't offer Try again while the check refuses under a harness that isn't installed", async () => {
    const { page, answer } = await failedTurnWhileStarting("not-installed");
    await answer(refused);
    expect(page.textContent).toContain("Sorter can't run until Claude Code is installed.");
    expect(buttonNamed(page, "Try again")).toBeUndefined();
  });

  it("brings up the Callout with focus on its first line when Send anyway meets a refusing check", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    await sendMessage(page, key);
    await answer(refused);
    await act(async () => buttonNamed(page, "Send anyway")?.click());
    expect(page.textContent).not.toContain("Send anyway");
    expect(document.activeElement?.textContent).toBe(cantRun);
    expect(requests).toHaveLength(1);
    expect(box(page).value).toBe(key);
  });

  it("brings up the Callout with focus on its first line when Send anyway waited and the check refuses", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    await sendMessage(page, key);
    await act(async () => buttonNamed(page, "Send anyway")?.click());
    expect(page.textContent).not.toContain("Send anyway");
    await answer(refused);
    expect(document.activeElement?.textContent).toBe(cantRun);
    expect(requests).toHaveLength(1);
    expect(box(page).value).toBe(key);
  });

  it("brings up the Callout with focus on its first line when Try again waited under a held message and the check refuses", async () => {
    const { page, requests, answer } = await failedTurnWhileStarting();
    await sendMessage(page, key);
    await act(async () => buttonNamed(page, "Try again")?.click());
    await answer(refused);
    expect(page.textContent).not.toContain("Send anyway");
    expect(document.activeElement?.textContent).toBe(cantRun);
    expect(requests).toHaveLength(1);
    expect(box(page).value).toBe(key);
  });

  it("brings up the Callout from a reply's button under a held message while the check refuses", async () => {
    const { page, requests, answer } = await savedChatWhileStarting();
    await sendMessage(page, key);
    await answer(refused);
    await act(async () => buttonNamed(page, choice)?.click());
    expect(page.textContent).not.toContain("Send anyway");
    expect(document.activeElement?.textContent).toBe(cantRun);
    expect(requests).toHaveLength(0);
    expect(box(page).value).toBe(key);
  });

  it("brings up the Callout with focus on its first line when a reply's button waited under a held message and the check refuses", async () => {
    const { page, requests, answer } = await savedChatWhileStarting();
    await sendMessage(page, key);
    await act(async () => buttonNamed(page, choice)?.click());
    await answer(refused);
    expect(page.textContent).not.toContain("Send anyway");
    expect(document.activeElement?.textContent).toBe(cantRun);
    expect(requests).toHaveLength(0);
  });

  it("keeps a waiting message in the box when it can't go once the check passes", async () => {
    const { host, requests } = scriptedHost();
    const held = heldCheck();
    const page = await show(
      <ToastStoreProvider store={createToastStore()}>
        <ChatThatCantSend host={host} sandboxStartCheck={held.check} />
      </ToastStoreProvider>,
    );
    await sendMessage(page, "Sort this mail");
    await held.answer({ ok: true });
    expect(requests).toHaveLength(0);
    expect(box(page).value).toBe("Sort this mail");
  });
});

verifies("agents.chat.not-trusted", () => {
  it("keeps the message in the box when the send after trust can't start", async () => {
    const { host, requests } = scriptedHost();
    let sends = 0;
    // The engine finds the workspace isn't trusted; once trusted, another turn started first.
    const send = (message: string, refusedByEngine?: (message: string) => void) => {
      sends += 1;
      if (sends === 1) refusedByEngine?.(message);
      return false;
    };
    const page = await show(
      <ToastStoreProvider store={createToastStore()}>
        <ChatThatCantSend host={host} send={send} askTrust={async () => true} />
      </ToastStoreProvider>,
    );
    await sendMessage(page, "Sort this mail");
    await vi.waitFor(() => expect(sends).toBe(2));
    expect(requests).toHaveLength(0);
    expect(box(page).value).toBe("Sort this mail");
  });
});

const refused: SandboxStartResult = { ok: false, reason: "bubblewrap-missing" };
const cantRun = "Sorter can't run: the sandbox can't start on this computer.";
/** Text shaped like a key, so Send holds it and offers Send anyway. */
const key = `sk-${"a1B2".repeat(6)}`;

/**
 * Sorter's chat whose every send answers that another turn started first, unless `send` says
 * otherwise; `askTrust` stands in for the trust gate.
 */
function ChatThatCantSend({
  host,
  sandboxStartCheck,
  send = () => false,
  askTrust,
}: {
  readonly host: ReturnType<typeof scriptedHost>["host"];
  readonly sandboxStartCheck?: SandboxStartCheck;
  readonly send?: TryItChat["send"];
  readonly askTrust?: TryItChat["askTrust"];
}) {
  const chat = useTryItChat({ host, agent: sorter, name: "Sorter", announce: () => {} });
  return (
    <TryItChatView
      chat={{ ...chat, send, askTrust: askTrust ?? chat.askTrust }}
      name="Sorter"
      harness="claude-code"
      harnessStrip={null}
      ways={{ goToKeyField: () => {}, openHarness: () => {}, setTheKey: () => {} }}
      sandboxStartCheck={sandboxStartCheck}
    />
  );
}
