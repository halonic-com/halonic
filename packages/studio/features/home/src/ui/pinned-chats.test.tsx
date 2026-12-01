// @vitest-environment jsdom
import { preferenceStoreKey } from "@halonicjs/app";
import {
  type AiChats,
  AiChatsService,
  type ChatSummary,
} from "@halonicjs/studio-feature-assistant/api";
import {
  createToastStore,
  NarrowProvider,
  ToastRegion,
  type ToastStore,
  ToastStoreProvider,
} from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { homePinsIn } from "../chat-pins.ts";
import { HomeContentPane } from "./home-content-pane.tsx";
import { HomeListColumn } from "./home-list-column.tsx";

let root: Root | undefined;
let element: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  element?.remove();
  root = undefined;
  element = undefined;
});

function summary(id: string, title: string): ChatSummary {
  const at = "2026-11-26T09:00:00.000Z";
  return { id, kind: "build", title, lastUsedAt: at, answering: false, itemsToReview: 0 };
}

/** The folder's chats, newest message first, as the Assistant lists them. */
function chatsOf(listed: readonly ChatSummary[]): AiChats {
  return {
    list: async () => listed,
    subscribe: () => () => {},
    newChat: async () => "new-chat",
    open: () => () => {},
    openInTab: () => {},
    // The ⋮ as the Assistant draws it: the caller's entries first.
    render: (_chatId, _context, _onLeave, actions = []) =>
      actions.map((action) => (
        <button key={action.id} type="button" data-pin={action.id} onClick={action.onSelect}>
          {action.label}
        </button>
      )),
  };
}

/** A context with the chats and the device's preferences, as one map. */
function contextWith(chats: AiChats): WorkspaceContext {
  const kept = new Map<string, string>();
  const preferences = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
  const services = new Map<unknown, unknown>([
    [AiChatsService, chats],
    [preferenceStoreKey, preferences],
  ]);
  const find = (key: unknown) => services.get(key);
  return {
    services: { get: find, find },
    announcer: { announce: vi.fn() },
  } as unknown as WorkspaceContext;
}

/** Home's list and Triage open in the content pane, one pane at a time when `onePane`. */
async function show(context: WorkspaceContext, onePane = false, toasts?: ToastStore) {
  element = document.createElement("div");
  document.body.append(element);
  const shown = element;
  root = createRoot(shown);
  const store = toasts ?? createToastStore();
  await act(async () =>
    root?.render(
      <NarrowProvider narrow={onePane}>
        <ToastStoreProvider store={store}>
          <HomeListColumn context={context} open={undefined} setOpen={() => {}} />
          <HomeContentPane context={context} open="triage" setOpen={() => {}} sections={null} />
          <ToastRegion store={store} />
        </ToastStoreProvider>
      </NarrowProvider>,
    ),
  );
  return shown;
}

async function pickPin(
  page: HTMLElement,
  chats: AiChats,
  context: WorkspaceContext,
  chatId: string,
) {
  if (chatId === "triage") {
    await act(async () => page.querySelector<HTMLButtonElement>("[data-pin]")?.click());
    return;
  }
  // Another chat's entry: the same store, so the list column hears it.
  await act(async () => void homePinsIn(chats, context).toggle(chatId, { toast: false }));
}

function rows(page: HTMLElement): string[] {
  return [...page.querySelectorAll("tr")].map((row) => row.textContent?.trim() ?? "");
}

const fourChats = [
  summary("digest", "Digest"),
  summary("triage", "Triage"),
  summary("billing", "Billing"),
  summary("onboarding", "Onboarding"),
];

verifies("home.pinned-chats", () => {
  it('lists the pinned chat first under "Pinned", and reads out each pin and unpin', async () => {
    const chats = chatsOf(fourChats.slice(0, 2));
    const context = contextWith(chats);
    const page = await show(context);
    expect(page.querySelector("[data-pin]")?.textContent).toBe("Pin chat");
    expect(page.querySelector("[data-pin]")?.getAttribute("data-pin")).toBe("home.pin");
    await pickPin(page, chats, context, "triage");
    expect(page.querySelector("[data-pinned-chats] h3")?.textContent).toBe("Pinned");
    expect(rows(page)).toEqual(["Triage", "Digest"]);
    expect(context.announcer.announce).toHaveBeenLastCalledWith("Chat pinned.", "polite");
    expect(page.querySelector("[data-pin]")?.textContent).toBe("Unpin chat");
    await pickPin(page, chats, context, "triage");
    expect(page.querySelector("[data-pinned-chats]")).toBeNull();
    expect(rows(page)).toEqual(["Digest", "Triage"]);
    expect(context.announcer.announce).toHaveBeenLastCalledWith("Chat unpinned.", "polite");
  });

  it('keeps three pins and says "You can pin up to 3 chats." under New chat', async () => {
    const chats = chatsOf(fourChats);
    const context = contextWith(chats);
    const page = await show(context);
    for (const chat of ["digest", "billing", "onboarding"])
      await pickPin(page, chats, context, chat);
    await pickPin(page, chats, context, "triage");
    expect(rows(page)).toEqual(["Onboarding", "Billing", "Digest", "Triage"]);
    expect(page.textContent).toContain("You can pin up to 3 chats.");
    expect(context.announcer.announce).toHaveBeenLastCalledWith(
      "You can pin up to 3 chats.",
      "polite",
    );
  });

  it("leaves the full line readable, reads it out once and shows no toast beside the list", async () => {
    const chats = chatsOf(fourChats);
    const context = contextWith(chats);
    const toasts = createToastStore();
    const toastShown = vi.spyOn(toasts, "show");
    const page = await show(context, false, toasts);
    for (const chat of ["digest", "billing", "onboarding"])
      await pickPin(page, chats, context, chat);
    await pickPin(page, chats, context, "triage");
    const line = page.querySelector("[data-pins-full]");
    expect(line?.textContent).toBe("You can pin up to 3 chats.");
    expect(line?.closest("[aria-hidden]")).toBeNull();
    expect(line?.closest("[aria-live], [role=status], [role=alert]")).toBeNull();
    const fullReadOuts = vi
      .mocked(context.announcer.announce)
      .mock.calls.filter(([words]) => words === "You can pin up to 3 chats.");
    expect(fullReadOuts).toHaveLength(1);
    expect(toastShown).not.toHaveBeenCalled();
  });

  it("says a fourth pin in a toast while one pane shows the chat", async () => {
    const chats = chatsOf(fourChats);
    const context = contextWith(chats);
    const toasts = createToastStore();
    const toastShown = vi.spyOn(toasts, "show");
    const page = await show(context, true, toasts);
    for (const chat of ["digest", "billing", "onboarding"])
      await pickPin(page, chats, context, chat);
    await pickPin(page, chats, context, "triage");
    await pickPin(page, chats, context, "triage");
    expect(toastShown).toHaveBeenCalledWith({ tone: "info", title: "You can pin up to 3 chats." });
    expect(toastShown).toHaveBeenCalledTimes(2);
    expect(page.querySelector("nav")?.textContent).not.toContain("You can pin up to 3 chats.");
  });
});
