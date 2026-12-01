// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChatMenuAction } from "../api.ts";
import {
  chatOf,
  fakeHost,
  hostContextOf,
  installFakePopover,
  show,
  triageQuestion,
  unmount,
} from "../test-support.tsx";
import { aiChats } from "./ai-chats.tsx";

let restorePopover = () => {};

beforeEach(() => {
  restorePopover = installFakePopover();
});

afterEach(() => {
  unmount();
  restorePopover();
});

/** Draws "Triage" in Home's pane with `actions`, the way Home does. */
async function triagePane(actions?: readonly ChatMenuAction[]) {
  const fake = fakeHost([chatOf("triage", triageQuestion, "Triage")]);
  const context = hostContextOf(fake, vi.fn);
  aiChats.open("triage", context);
  return show(aiChats.render("triage", context, () => {}, actions));
}

async function openMenu(pane: HTMLElement) {
  const more = pane.querySelector<HTMLElement>("button[aria-label='More actions for Triage']");
  await act(async () => more?.click());
}

/** The open menu's entries, a divider as "—". */
function menuEntries(): string[] {
  const menu = document.querySelector("[role=menu]");
  return [...(menu?.querySelectorAll("[role^=menuitem], hr") ?? [])].map((each) =>
    each.tagName === "HR" ? "—" : (each.textContent?.trim() ?? ""),
  );
}

verifies("assistant.home.chat-menu", () => {
  it("lists Home's entries first, above Rename and Delete chat…, and calls Home back", async () => {
    const pin = vi.fn();
    const pane = await triagePane([{ id: "pin", label: "Pin chat", onSelect: pin }]);
    await openMenu(pane);
    expect(menuEntries()).toEqual(["Pin chat", "—", "Rename", "—", "Delete chat…"]);
    const entry = [...document.querySelectorAll<HTMLElement>("[role^=menuitem]")].find(
      (each) => each.textContent?.includes("Pin chat") === true,
    );
    await act(async () => entry?.click());
    expect(pin).toHaveBeenCalledOnce();
  });

  it("keeps ⋮ as before without entries", async () => {
    const pane = await triagePane();
    await openMenu(pane);
    expect(menuEntries()).toEqual(["Rename", "—", "Delete chat…"]);
  });

  it("shows Home's new entries in the open pane when Home draws it again", async () => {
    const fake = fakeHost([chatOf("triage", triageQuestion, "Triage")]);
    const context = hostContextOf(fake, vi.fn);
    aiChats.open("triage", context);
    let setPinned: (pinned: boolean) => void = () => {};
    function HomePane() {
      const [pinned, set] = useState(false);
      setPinned = set;
      const action = pinned
        ? { id: "unpin", label: "Unpin chat", onSelect: () => set(false) }
        : { id: "pin", label: "Pin chat", onSelect: () => set(true) };
      return aiChats.render("triage", context, () => {}, [action]);
    }
    const pane = await show(<HomePane />);
    const section = pane.querySelector("section");
    await openMenu(pane);
    expect(menuEntries()[0]).toBe("Pin chat");
    await act(async () => setPinned(true));
    expect(menuEntries()[0]).toBe("Unpin chat");
    // The same pane, not a new one: the chat wasn't drawn anew.
    expect(pane.querySelector("section")).toBe(section);
  });
});
