// @vitest-environment jsdom
import type { MessagingId } from "@halonicjs/ports";
import { NarrowProvider } from "@halonicjs/studio-kit";
import type { ChatOpens } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act, StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Messenger } from "../messenger.ts";
import { MessengerViewState } from "../messenger-view-state.ts";
import { openChat, settle } from "../test-support/page.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { MessengerPage } from "./messenger-page.tsx";

afterEach(unmountAll);

/** Acme with a chat with Chief and one with Liam. */
function acmeChats() {
  const messaging = new FakeAgentMessaging();
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const [chief, liam] = ["Chief", "Liam"].map((name) => messaging.addAgent(acme.id, { name }));
  if (chief === undefined || liam === undefined) throw new Error("no agents");
  const chiefChat = messaging.addConversation(chief.id);
  const liamChat = messaging.addConversation(liam.id);
  const messenger = new Messenger(messaging);
  return { messenger, view: new MessengerViewState(messenger), chiefChat, liamChat };
}

/** The shell's hand-overs, where a chat quick ask's box handed `waiting` over as the window opened. */
function handedOver(waiting: MessagingId): ChatOpens {
  return { takePending: async () => waiting, subscribe: () => () => undefined };
}

async function openPage(messenger: Messenger, view: MessengerViewState, opens?: ChatOpens) {
  const page = render(
    <StrictMode>
      <NarrowProvider narrow={false}>
        <MessengerPage messenger={messenger} view={view} opens={opens} />
      </NarrowProvider>
    </StrictMode>,
  );
  await settle();
  return page;
}

/** The open chat's name, from its header. */
function openChatName(page: HTMLElement): string | null | undefined {
  return page.querySelector("main header h2")?.textContent;
}

verifies("messenger.window-chat", () => {
  describe("MessengerViewState.reopen", () => {
    it("opens the kept chat while it is listed, asked before the page shows", async () => {
      const { messenger, view, liamChat } = acmeChats();

      expect(await view.reopen(liamChat.id)).toBe(true);
      const page = await openPage(messenger, view);

      expect(openChatName(page)).toBe("Liam");
      expect(view.shown.id).toBe(liamChat.id);
    });

    it("opens the kept chat asked after the page shows", async () => {
      const { messenger, view, liamChat } = acmeChats();
      const page = await openPage(messenger, view);

      await act(async () => {
        await view.reopen(liamChat.id);
      });
      await settle();

      expect(openChatName(page)).toBe("Liam");
    });

    it("leaves the chats list showing when the kept chat is gone", async () => {
      const { messenger, view } = acmeChats();

      expect(await view.reopen("chat-deleted")).toBe(false);
      const page = await openPage(messenger, view);

      expect(openChatName(page)).toBeUndefined();
      expect(view.shown.id).toBeUndefined();
    });

    it("leaves a chat handed over open, with the focus in its box", async () => {
      const { messenger, view, chiefChat, liamChat } = acmeChats();
      const page = await openPage(messenger, view, handedOver(liamChat.id));

      let asked: boolean | undefined;
      await act(async () => {
        asked = await view.reopen(chiefChat.id);
      });
      await settle();

      expect(asked).toBe(false);
      expect(openChatName(page)).toBe("Liam");
      expect(document.activeElement).toBe(page.querySelector("main textarea"));
    });

    it("leaves a chat the person picked open", async () => {
      const { messenger, view, chiefChat } = acmeChats();
      const page = await openPage(messenger, view);
      await openChat(page, "Liam");

      await act(async () => {
        await view.reopen(chiefChat.id);
      });
      await settle();

      expect(openChatName(page)).toBe("Liam");
    });

    it("asks for nothing once its window stops", async () => {
      const { messenger, view, liamChat } = acmeChats();
      const stopping = new AbortController();
      const reopened = view.reopen(liamChat.id, stopping.signal);
      stopping.abort();

      expect(await reopened).toBe(false);
      const page = await openPage(messenger, view);
      expect(openChatName(page)).toBeUndefined();
    });
  });

  describe("MessengerViewState.shown", () => {
    it("tells its watchers each chat the page shows, once per change", async () => {
      const { messenger, view, chiefChat, liamChat } = acmeChats();
      const watcher = vi.fn();
      view.shown.watch(watcher);
      const page = await openPage(messenger, view);

      await openChat(page, "Liam");
      await openChat(page, "Chief");

      expect(watcher.mock.calls).toEqual([[liamChat.id], [chiefChat.id]]);
    });
  });
});
