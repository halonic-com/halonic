// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { DESKTOP_WIDTH, renderPhoneWindow, settle } from "../test-support/phone-window.tsx";
import { unmountAll } from "../test-support/render.tsx";

/** A tablet's width: from the phone layout's 600px up to the wide window's 900px. */
const TABLET_WIDTH = 768;
/** 200 % zoom on a 1280 × 800 screen: 400px high, under the kit's `short` 36em. */
const SHORT_HEIGHT = 400;

let media: FakeMediaQueries;
const restores: (() => void)[] = [];

function install(width: number, height?: number) {
  media = new FakeMediaQueries(width, height);
  restores.push(media.install(), fakeShowModal());
}

afterEach(() => {
  unmountAll();
  for (const restore of restores.splice(0)) restore();
});

function Page() {
  return <h1 tabIndex={-1}>Page</h1>;
}

/** Library and Inbox, as the features add them. */
const subApps = defineFeature({
  id: "sub-apps",
  title: "Sub-apps",
  register(studio) {
    const load = async () => ({ Page });
    for (const [id, label, order] of [
      ["library", "Library", 20],
      ["inbox", "Inbox", 40],
    ] as const) {
      studio.places.add({ id, view: "Page", load });
      studio.rail.add({ id, label, icon: id, order, holds: [id], opens: id, shows: () => true });
    }
  },
});

/** The names shown under the rail's icons, Settings included. */
function shownNames(container: HTMLElement) {
  return [...container.querySelectorAll('nav[aria-label="Apps"] [data-rail-name]')].map(
    (name) => name.textContent,
  );
}

// HAL-20673 rail flows, line 45: at a tablet's width the rail shows each entry's name.
verifies("shell.rail-tablet", () => {
  it("shows each entry's name under its icon at a tablet's width, hidden from screen readers", async () => {
    install(TABLET_WIDTH);
    const { container } = renderPhoneWindow([subApps]);
    await settle();

    expect(shownNames(container)).toEqual(["Home", "Library", "Inbox", "Settings"]);
    const names = [...container.querySelectorAll("[data-rail-name]")];
    expect(names.every((name) => name.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("draws the selected entry's name in the text colour and the others muted", async () => {
    install(TABLET_WIDTH);
    const { container } = renderPhoneWindow([subApps]);
    await settle();

    const home = container.querySelector('nav[aria-label="Apps"] [data-rail-name]');
    const library = container.querySelectorAll('nav[aria-label="Apps"] [data-rail-name]')[1];
    expect(home?.className.split(" ")).toContain("text-fg");
    expect(library?.className.split(" ")).toContain("text-fg-muted");
  });

  it("shows no names on a wide window", async () => {
    install(DESKTOP_WIDTH);
    const { container } = renderPhoneWindow([subApps]);
    await settle();

    expect(container.querySelector('nav[aria-label="Apps"]')).not.toBeNull();
    expect(shownNames(container)).toEqual([]);
  });

  it("shows no names at a tablet's width when the window is too short for them", async () => {
    install(TABLET_WIDTH, SHORT_HEIGHT);
    const { container } = renderPhoneWindow([subApps]);
    await settle();

    expect(container.querySelector('nav[aria-label="Apps"]')).not.toBeNull();
    expect(shownNames(container)).toEqual([]);
    act(() => media.resize(TABLET_WIDTH, 800));
    expect(shownNames(container)).toEqual(["Home", "Library", "Inbox", "Settings"]);
  });

  it("shows the names when a wide window is narrowed to a tablet's width, without a reload", async () => {
    install(DESKTOP_WIDTH);
    const { container } = renderPhoneWindow([subApps]);
    await settle();

    act(() => media.resize(TABLET_WIDTH));
    expect(shownNames(container)).toEqual(["Home", "Library", "Inbox", "Settings"]);
    act(() => media.resize(DESKTOP_WIDTH));
    expect(shownNames(container)).toEqual([]);
  });
});
