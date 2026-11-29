// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineFeature } from "../feature.ts";
import { phonePlaceTops } from "../phone/place-stacks.ts";
import type { FolderFacts } from "../points/rail.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { PHONE_WIDTH, renderPhoneWindow } from "../test-support/phone-window.tsx";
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

/** A feature whose Messenger rail entry opens the page the phone's bar reads, shown as `shows` says. */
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
