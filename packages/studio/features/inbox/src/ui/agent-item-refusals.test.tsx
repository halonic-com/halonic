// @vitest-environment jsdom

import type { ServiceKey } from "@halonicjs/app";
import type { AgentMessaging } from "@halonicjs/ports";
import { ClipboardProvider, OpenExternalProvider } from "@halonicjs/studio-kit";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApprovalKey } from "../approval-key.ts";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { ApprovalKeyService } from "../service-keys.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { ApprovalKeyProvider } from "./approval-key-context.tsx";
import { InboxView } from "./inbox-page.tsx";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
});

const asked = new Date(2026, 10, 24, 10, 0);

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** A fake with the source "Paperclip · Acme" and one open yes/no question from Chief. */
function acme() {
  const messaging = new FakeAgentMessaging({ now: () => asked });
  const source = messaging.addSource({ label: "Paperclip · Acme", provider: "paperclip" });
  const chief = messaging.addAgent(source.id, { name: "Chief" });
  const item = messaging.addInboxItem(source.id, {
    question: "Paint the acme shed?",
    from: { kind: "agent", agent: chief.id, name: "Chief" },
  });
  return { messaging, item };
}

/** The window's services with `approvalKey` as its only one, as the desktop app provides it. */
function servicesWith(approvalKey: ApprovalKey | undefined) {
  return {
    get<Service>(key: ServiceKey<Service>): Service {
      throw new Error(`no ${key.name}`);
    },
    find<Service>(key: ServiceKey<Service>): Service | undefined {
      return key.name === ApprovalKeyService.name
        ? (approvalKey as Service | undefined)
        : undefined;
    },
  };
}

async function openFirstItem(
  messaging: AgentMessaging,
  approvalKey?: ApprovalKey,
  writeClipboard: (text: string) => Promise<boolean> = async () => true,
): Promise<HTMLElement> {
  const inbox = new Inbox(fakeRuns([]).runs);
  const root = render(
    <OpenExternalProvider openExternal={vi.fn(async () => {})}>
      <ClipboardProvider writeClipboard={writeClipboard}>
        <ApprovalKeyProvider services={servicesWith(approvalKey)}>
          <InboxView inbox={inbox} now={() => asked} agentMessaging={messaging} />
        </ApprovalKeyProvider>
      </ClipboardProvider>
    </OpenExternalProvider>,
  );
  await settled();
  const cell = root.querySelector<HTMLElement>('[role="grid"] tr [role="gridcell"]');
  if (cell === null) throw new Error("no row");
  await click(cell);
  return root;
}

function button(root: HTMLElement, name: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name));
  if (found === undefined) throw new Error(`no button "${name}"`);
  return found;
}

async function click(target: HTMLElement) {
  await act(async () => {
    target.click();
  });
  await settled();
}

verifies("inbox.answer-refused", () => {
  describe("an answer the source refuses", () => {
    it("says to answer a bad-answer in Paperclip, with no Try again", async () => {
      const { messaging } = acme();
      const answer = vi
        .spyOn(messaging, "answer")
        .mockResolvedValueOnce({ outcome: "refused", reason: "bad-answer" });
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Couldn't record your decision. Your answer doesn't fit this card, so answer it in Paperclip.",
      );
      expect(() => button(root, "Try again")).toThrow();
      expect(answer).toHaveBeenCalledTimes(1);
    });

    it("shows the failure line for not-found, and Try again sends the same answer", async () => {
      const { messaging, item } = acme();
      const answer = vi
        .spyOn(messaging, "answer")
        .mockResolvedValueOnce({ outcome: "refused", reason: "not-found" });
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        "Couldn't record your decision.",
      );
      await click(button(root, "Try again"));
      expect(answer).toHaveBeenCalledTimes(2);
      expect(answer).toHaveBeenLastCalledWith(item.id, { kind: "option", option: "yes" });
    });
  });

  describe("an approve the shell couldn't confirm on this computer (HAL-22589)", () => {
    /** The shell's `unconfirmed` refusal as the agent host transport throws it. */
    function unconfirmed(reason: string): Error {
      return Object.assign(new Error("The shell refused the agent host call."), {
        kind: "unconfirmed",
        reason,
      });
    }

    function alertText(root: HTMLElement): string | null | undefined {
      return root.querySelector('[role="alert"]')?.textContent;
    }

    it.each([
      [
        "macos",
        "Halonic can't read its approval key from the Keychain, so it can't confirm approvals on this computer. Unlock your login keychain in Keychain Access, then quit Halonic and open it again.",
      ],
      [
        "windows",
        "Halonic can't read its approval key from Windows Credential Manager, so it can't confirm approvals on this computer. Check that you're signed in to Windows with your own account, not someone else's, then quit Halonic and open it again.",
      ],
      [
        "linux",
        "Halonic can't read its approval key from your keyring, so it can't confirm approvals on this computer. Unlock your keyring, such as GNOME Keyring or KWallet, then quit Halonic and open it again.",
      ],
    ] as const)(
      "names the password store and its step on %s with no key",
      async (platform, line) => {
        const { messaging, item } = acme();
        const answer = vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("no-key"));
        const root = await openFirstItem(messaging, { platform });

        await click(button(root, "Yes"));

        expect(alertText(root)).toBe(
          `Couldn't record your decision. ${line} You can still choose another answer.`,
        );
        expect(() => button(root, "Try again")).toThrow();
        await click(button(root, "No"));
        expect(answer).toHaveBeenLastCalledWith(item.id, { kind: "option", option: "no" });
      },
    );

    it("says your computer's password store with no key where the OS isn't known", async () => {
      // The served and phone Studios provide no ApprovalKeyService.
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("no-key"));
      const root = await openFirstItem(messaging);

      await click(button(root, "Yes"));

      expect(alertText(root)).toBe(
        "Couldn't record your decision. Halonic can't read its approval key from your computer's password store, so it can't confirm approvals on this computer. Unlock the password store, then quit Halonic and open it again. You can still choose another answer.",
      );
      expect(() => button(root, "Try again")).toThrow();
    });

    it("names the lost-key fix, with no Show folder, where the app can't show the file", async () => {
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("other-key"));
      const root = await openFirstItem(messaging, { platform: "windows" });

      await click(button(root, "Yes"));

      expect(alertText(root)).toBe(
        "Couldn't record your decision. Halonic is set up with another computer's approval key. Quit Halonic, delete approvals/confirmer-key.json in the Halonic profile folder, and open Halonic again.",
      );
      expect(() => button(root, "Show folder")).toThrow();
      expect(() => button(root, "Try again")).toThrow();
    });

    it("offers Show folder for another computer's key, which shows the key file", async () => {
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("other-key"));
      const showKeyFolder = vi.fn(async () => true);
      const root = await openFirstItem(messaging, { platform: "macos", showKeyFolder });

      await click(button(root, "Yes"));
      await click(button(root, "Show folder"));

      expect(alertText(root)).toBe(
        "Couldn't record your decision. Halonic is set up with another computer's approval key. Show the folder, quit Halonic, delete confirmer-key.json, and open Halonic again.Show folder",
      );
      expect(showKeyFolder).toHaveBeenCalledTimes(1);
      expect(() => button(root, "Try again")).toThrow();
    });

    it("says the key file is gone when Show folder finds nothing to show", async () => {
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("other-key"));
      const root = await openFirstItem(messaging, {
        platform: "linux",
        showKeyFolder: async () => false,
      });

      await click(button(root, "Yes"));
      await click(button(root, "Show folder"));

      expect(alertText(root)).toContain(
        "The key file is already gone, so quit Halonic and open it again.",
      );
    });

    it("says the file manager didn't open the folder, with its reason only in Copy details", async () => {
      // HAL-22838: the OS's own text is never the reason on screen (microcopy 1.4, 1.6 E3).
      const { messaging } = acme();
      vi.spyOn(messaging, "answer").mockRejectedValueOnce(unconfirmed("other-key"));
      const writeClipboard = vi.fn(async () => true);
      const root = await openFirstItem(
        messaging,
        {
          platform: "windows",
          showKeyFolder: () => Promise.reject("Access is denied. (os error 5)"),
        },
        writeClipboard,
      );

      await click(button(root, "Yes"));
      await click(button(root, "Show folder"));

      expect(alertText(root)).toContain(
        "Couldn't show the folder: your file manager didn't open it.Copy details",
      );
      expect(alertText(root)).not.toContain("Access is denied");
      await click(button(root, "Copy details"));
      expect(writeClipboard).toHaveBeenCalledWith(
        expect.stringContaining("Access is denied. (os error 5)"),
      );
    });
  });
});
