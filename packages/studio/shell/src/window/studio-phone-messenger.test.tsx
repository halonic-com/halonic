// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineFeature } from "../feature.ts";
import { phonePlaceTops } from "../phone/place-stacks.ts";
import type { FolderFacts, FolderFactsSource } from "../points/rail.ts";
import { workspaceProjectFacts } from "../rail/window-rail.tsx";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import {
  DESKTOP_WIDTH,
  PHONE_WIDTH,
  renderPhoneWindow,
  settle,
} from "../test-support/phone-window.tsx";
import { unmountAll } from "../test-support/render.tsx";

let restoreMedia: () => void;
let restoreModal: () => void;

beforeEach(() => {
  restoreMedia = new FakeMediaQueries(PHONE_WIDTH).install();
  restoreModal = fakeShowModal();
});

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  restoreModal();
  restoreMedia();
  window.history.replaceState(null, "");
});

function InboxView() {
  return <h1 tabIndex={-1}>Inbox</h1>;
}

const inboxFeature = defineFeature({
  id: "inbox",
  title: "Inbox",
  register(studio) {
    studio.places.add({ id: "inbox", view: "InboxView", load: async () => ({ InboxView }) });
  },
});

/** A feature whose Messenger rail entry opens the page the phone's bar reads, as `shows` says. */
function messengerFeature(shows: (facts: FolderFacts) => boolean) {
  return defineFeature({
    id: "messenger",
    title: "Messenger",
    register(studio) {
      studio.rail.add({
        id: "messenger",
        label: "Messenger",
        icon: "messenger",
        order: 30,
        holds: ["messenger"],
        opens: phonePlaceTops.messenger.key,
        shows,
      });
    },
  });
}

/** The open folder's facts, changed by hand: `set` tells the window, as the app's source does. */
class HandFacts implements FolderFactsSource {
  facts: FolderFacts = workspaceProjectFacts;
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  set(facts: FolderFacts) {
    this.facts = facts;
    for (const listener of this.listeners) listener();
  }
}

/** The names under the icons of the window's bottom navigation, in its order. */
function placeNames(container: HTMLElement) {
  const links = container.querySelectorAll('nav[aria-label="Places"] a');
  return [...links].map((link) => link.lastElementChild?.textContent);
}

verifies("shell.studio-phone", () => {
  it("shows Messenger after Home while its rail entry shows for the open folder", () => {
    const { container } = renderPhoneWindow([inboxFeature, messengerFeature(() => true)]);

    expect(placeNames(container)).toEqual(["Home", "Messenger", "Inbox", "More"]);
  });

  it("shows no Messenger while its rail entry doesn't show for the open folder", () => {
    const { container } = renderPhoneWindow([inboxFeature, messengerFeature(() => false)]);

    expect(placeNames(container)).toEqual(["Home", "Inbox", "More"]);
  });

  it("shows no Messenger without the entry", () => {
    const { container } = renderPhoneWindow([inboxFeature]);

    expect(placeNames(container)).toEqual(["Home", "Inbox", "More"]);
  });
});

verifies("shell.rail-entries", () => {
  it("keeps Messenger while the phone shows it, when its rule stops holding", () => {
    // The desktop's active tab stays on Home while the phone moves between its own places, so the
    // entry to keep is the one the phone's page is in (HAL-21389).
    const facts = new HandFacts();
    const window = renderPhoneWindow(
      [inboxFeature, messengerFeature((folder) => folder.hasItems)],
      facts,
    );
    window.tapPlace("Messenger");
    expect(window.title()).toBe("Messenger");

    act(() => facts.set({ ...workspaceProjectFacts, hasItems: false }));

    expect(placeNames(window.container)).toEqual(["Home", "Messenger", "Inbox", "More"]);
  });

  it("drops Messenger once the phone shows another place, when its rule no longer holds", async () => {
    const facts = new HandFacts();
    const window = renderPhoneWindow(
      [inboxFeature, messengerFeature((folder) => folder.hasItems)],
      facts,
    );
    window.tapPlace("Messenger");
    act(() => facts.set({ ...workspaceProjectFacts, hasItems: false }));

    window.tapPlace("Inbox");
    await settle();

    expect(placeNames(window.container)).toEqual(["Home", "Inbox", "More"]);
  });

  it("keeps the active tab's entry in the desktop's rail, when its rule stops holding", () => {
    // The phone's page stays on Home on the desktop, so it must not be the page whose entry is kept.
    restoreMedia();
    restoreMedia = new FakeMediaQueries(DESKTOP_WIDTH).install();
    const facts = new HandFacts();
    const { container } = renderPhoneWindow(
      [inboxFeature, messengerFeature((folder) => folder.hasItems)],
      facts,
    );
    const rail = () =>
      [...container.querySelectorAll('nav[aria-label="Apps"] li [aria-label]')].map((button) =>
        button.getAttribute("aria-label"),
      );
    act(() =>
      container
        .querySelector<HTMLElement>('nav[aria-label="Apps"] [aria-label="Messenger"]')
        ?.click(),
    );
    expect(container.querySelector('nav[aria-label="Apps"] [aria-current="page"]')).not.toBeNull();

    act(() => facts.set({ ...workspaceProjectFacts, hasItems: false }));

    expect(rail()).toContain("Messenger");
  });
});
