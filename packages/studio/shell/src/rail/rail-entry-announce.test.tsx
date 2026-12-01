// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createAnnouncer } from "../announcer/announcer.ts";
import type { Registered } from "../points/point-store.ts";
import { homeRailEntry, type RailEntry } from "../points/rail.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { IconRail } from "./icon-rail.tsx";
import { railArrivalWords } from "./rail-entry-announce.ts";

afterEach(() => {
  unmountAll();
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

/** The rail with `first` as its entries, a way to give it others, and what the announcer said. */
function renderRail(first: readonly Registered<RailEntry>[]) {
  const announcer = createAnnouncer({ timers: new FakeTimers() });
  const said: string[] = [];
  vi.spyOn(announcer, "announce").mockImplementation((text) => {
    said.push(text);
  });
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
      />
    );
  }
  render(<Rail />);
  const show = (entries: readonly Registered<RailEntry>[]) => act(() => give(entries));
  return { said, show };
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

  it("joins two names with and", () => {
    expect(railArrivalWords(["Inbox", "Runs"])).toBe("Inbox and Runs are now in the sidebar.");
  });
});
