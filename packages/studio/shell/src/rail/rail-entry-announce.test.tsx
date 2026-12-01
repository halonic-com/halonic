// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createAnnouncer } from "../announcer/announcer.ts";
import { defineFeature } from "../feature.ts";
import type { Registered } from "../points/point-store.ts";
import {
  type FolderFacts,
  type FolderFactsSource,
  homeRailEntry,
  type RailEntry,
  type ShownRailEntryId,
} from "../points/rail.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { DESKTOP_WIDTH, renderPhoneWindow, settle } from "../test-support/phone-window.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { IconRail } from "./icon-rail.tsx";
import { railArrivalWords } from "./rail-entry-announce.ts";
import { workspaceProjectFacts } from "./window-rail.tsx";

const restores: (() => void)[] = [];

afterEach(() => {
  unmountAll();
  for (const restore of restores.splice(0)) restore();
  vi.restoreAllMocks();
});

function entry(id: RailEntry["id"], label: string): Registered<RailEntry> {
  return {
    id,
    label,
    icon: id,
    order: 10,
    holds: [id],
    opens: id,
    shows: () => true,
    featureId: id,
  };
}

const home: Registered<RailEntry> = { ...homeRailEntry, featureId: "shell" };
const code = entry("code", "Code");
const library = entry("library", "Library");
const messenger = entry("messenger", "Messenger");
const inbox = entry("inbox", "Inbox");
const runs = entry("runs", "Runs");
const changes = entry("changes", "Changes");

/**
 * The rail with `first` as its entries, a way to give it others, and what the announcer said.
 * `byRule` names the entries whose rule holds, as the window's facts do.
 */
function renderRail(first: readonly Registered<RailEntry>[], byRule?: ShownRailEntryId[]) {
  const announcer = createAnnouncer({ timers: new FakeTimers() });
  const said: string[] = [];
  vi.spyOn(announcer, "announce").mockImplementation((text) => {
    said.push(text);
  });
  const arrivals = byRule === undefined ? undefined : { byRule: new Set(byRule) };
  let give: (entries: readonly Registered<RailEntry>[]) => void = () => undefined;
  function Rail() {
    const [entries, setEntries] = useState(first);
    give = setEntries;
    return (
      <IconRail
        entries={entries}
        tabs={new TabSet()}
        placeOfKind={() => undefined}
        announcer={announcer}
        arrivals={arrivals}
      />
    );
  }
  render(<Rail />);
  const show = (entries: readonly Registered<RailEntry>[]) => act(() => give(entries));
  return { said, show };
}

/** Folder facts the test changes, which settle when the test says, as the app's listing does. */
class FakeFolderFacts implements FolderFactsSource {
  facts: FolderFacts = workspaceProjectFacts;
  settled = false;
  readonly #listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Changes whether a code folder is inside, settles the facts and tells the rail. */
  read(hasCodeFolderInside: boolean): void {
    this.facts = { ...this.facts, hasCodeFolderInside };
    this.settled = true;
    act(() => {
      for (const listener of this.#listeners) listener();
    });
  }
}

/** Code's entry, shown while a code folder is inside, as the Code feature adds it. */
const codeFeature = defineFeature({
  id: "acme-code",
  title: "Acme code",
  register(studio) {
    studio.rail.add({
      id: "code",
      label: "Code",
      icon: "code",
      order: 10,
      holds: ["file"],
      opens: undefined,
      shows: (facts) => facts.hasCodeFolderInside,
    });
  },
});

/** The window on a wide screen with `facts`, and what its announcer says about the rail. */
async function renderWindow(facts: FakeFolderFacts) {
  const media = new FakeMediaQueries(DESKTOP_WIDTH);
  restores.push(media.install(), fakeShowModal());
  const { container, announcer } = renderPhoneWindow([codeFeature], facts);
  const said: string[] = [];
  vi.spyOn(announcer, "announce").mockImplementation((text) => {
    if (text.endsWith("now in the sidebar.")) said.push(text);
  });
  await settle();
  const railShows = (name: string) =>
    container.querySelector(`nav[aria-label="Apps"] button[aria-label="${name}"]`) !== null;
  return { said, railShows };
}

// HAL-20673 rail flows, line 10: the announcer names the entries that appear.
verifies("shell.rail-entry-announce", () => {
  it("says nothing for the entries of the rail's first draw", () => {
    const { said } = renderRail([home, code, changes]);

    expect(said).toEqual([]);
  });

  it("names the entries that came with the folder's first item, in rail order", () => {
    const { said, show } = renderRail([home, code, changes]);

    show([home, code, library, messenger, inbox, runs, changes]);
    expect(said).toEqual(["Library, Messenger, Inbox and Runs are now in the sidebar."]);
  });

  it("says one entry is now in the sidebar", () => {
    const { said, show } = renderRail([home, inbox, changes]);

    show([home, code, inbox, changes]);
    expect(said).toEqual(["Code is now in the sidebar."]);
  });

  it("says nothing when an entry leaves, and names it again when it comes back", () => {
    const { said, show } = renderRail([home, code, inbox]);

    show([home, inbox]);
    expect(said).toEqual([]);
    show([home, code, inbox]);
    expect(said).toEqual(["Code is now in the sidebar."]);
  });

  it("says nothing for an entry the rail keeps only for the active tab", () => {
    const { said, show } = renderRail([home, inbox], ["home", "inbox"]);

    show([home, code, inbox]);
    expect(said).toEqual([]);
  });

  it("joins two names with and", () => {
    expect(railArrivalWords(["Inbox", "Runs"])).toBe("Inbox and Runs are now in the sidebar.");
  });

  it("says nothing for a code folder the facts' first reading finds after the rail was drawn", async () => {
    const facts = new FakeFolderFacts();
    const { said, railShows } = await renderWindow(facts);

    facts.read(true);
    expect(railShows("Code")).toBe(true);
    expect(said).toEqual([]);
  });

  it("names a code folder made after the facts' first reading found none", async () => {
    const facts = new FakeFolderFacts();
    const { said, railShows } = await renderWindow(facts);

    facts.read(false);
    expect(said).toEqual([]);
    facts.read(true);
    expect(railShows("Code")).toBe(true);
    expect(said).toEqual(["Code is now in the sidebar."]);
  });
});
