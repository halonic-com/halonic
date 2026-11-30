// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineFeature } from "../feature.ts";
import type { FolderFacts, FolderFactsSource } from "../points/rail.ts";
import { workspaceProjectFacts } from "../rail/window-rail.tsx";
import { createShell } from "../shell.ts";
import { homeLocation, TabSet } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { PHONE_WIDTH, renderPhoneWindow, settle } from "../test-support/phone-window.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { StudioPage } from "./studio-page.tsx";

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

function Rows() {
  return <p>rows</p>;
}

function Page() {
  return <h1 tabIndex={-1}>Page</h1>;
}

const load = async () => ({ Rows, Page });

/** Inbox, Runs, Library and Changes as the features add them: a place, an entry, Home's cards. */
const subApps = defineFeature({
  id: "sub-apps",
  title: "Sub-apps",
  register(studio) {
    for (const id of ["inbox", "runs", "library", "agents", "changes"] as const) {
      studio.places.add({ id, view: "Page", load });
    }
    const hasItems = (facts: FolderFacts) => facts.hasItems;
    const entry = { icon: "inbox", shows: hasItems };
    studio.rail.add({
      ...entry,
      id: "inbox",
      label: "Inbox",
      order: 40,
      holds: ["inbox"],
      opens: "inbox",
    });
    studio.rail.add({
      ...entry,
      id: "runs",
      label: "Runs",
      order: 50,
      holds: ["runs"],
      opens: "runs",
    });
    studio.rail.add({
      ...entry,
      id: "library",
      label: "Library",
      order: 20,
      holds: ["library", "agents"],
      opens: "library",
    });
    studio.rail.add({
      id: "changes",
      label: "Changes",
      icon: "changes",
      order: 60,
      holds: ["changes"],
      opens: "changes",
      shows: () => true,
    });
    studio.home.addCard({ id: "setup", view: "Rows", load });
    studio.home.addCard({ id: "needs-you", view: "Rows", load });
    studio.home.addCard({ id: "recent-runs", view: "Rows", load });
    studio.home.addCard({ id: "spend", view: "Rows", load });
  },
});

/** The open folder's facts, changed by hand: `set` tells the window, as the app's source does. */
class HandFacts implements FolderFactsSource {
  facts: FolderFacts;
  private readonly listeners = new Set<() => void>();

  constructor(facts: FolderFacts) {
    this.facts = facts;
  }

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

/** A code folder without items: its rail shows Home, Changes and Settings. */
const codeFolder: FolderFacts = { ...workspaceProjectFacts, kind: "code-folder", hasItems: false };

function homeSections(container: HTMLElement) {
  return [...container.querySelectorAll("main h2")].map((heading) => heading.textContent);
}

function moreRows(container: HTMLElement) {
  return [...container.querySelectorAll('main [role="grid"][aria-label="More"] tr')].map(
    (row) => row.querySelector("[role=gridcell]")?.textContent,
  );
}

// HAL-20673 rail flows, line 27: Home shows a section only while the rail shows its entry.
verifies("shell.home-sections", () => {
  it("leaves Needs you, Recent runs and Spend out of Home for a folder whose rail hides Inbox and Runs", async () => {
    const { container } = renderPhoneWindow([subApps], new HandFacts(codeFolder));
    await settle();

    expect(homeSections(container)).toEqual(["Get set up"]);
  });

  it("shows them once the folder's facts show Inbox and Runs in the rail", async () => {
    const facts = new HandFacts(codeFolder);
    const { container } = renderPhoneWindow([subApps], facts);
    await settle();

    act(() => facts.set(workspaceProjectFacts));
    await settle();
    expect(homeSections(container)).toEqual(["Get set up", "Needs you", "Recent runs", "Spend"]);
  });

  it("shows every section on a page that gets no rail, as before", async () => {
    const shell = createShell({ features: [subApps], timers: new FakeTimers() });
    const services = new MapTarget();
    shell.services.instantiate(services);
    const container = render(
      <StudioPage
        location={homeLocation}
        shell={shell}
        tabs={new TabSet()}
        announcer={shell.announcer}
        contextFor={(featureId) => shell.services.contextFor(featureId, services)}
      />,
    );
    await settle();

    const sections = [...container.querySelectorAll("h2")].map((heading) => heading.textContent);
    expect(sections).toEqual(["Get set up", "Needs you", "Recent runs", "Spend"]);
  });
});

// HAL-20673 rail flows, line 44: More lists the other shown entries in rail order, Settings last.
verifies("shell.more-page", () => {
  it("lists the rail's other entries for the open folder, then Settings, and no place an entry holds", async () => {
    const { container, tapPlace } = renderPhoneWindow([subApps]);
    await settle();

    tapPlace("More");
    // Agents is a place Library holds: Library's own list shows it, as beside the rail.
    expect(moreRows(container)).toEqual(["Library", "Changes", "Settings"]);
  });

  it("follows the folder's facts as the rail does", async () => {
    const facts = new HandFacts(codeFolder);
    const { container, tapPlace } = renderPhoneWindow([subApps], facts);
    await settle();

    tapPlace("More");
    expect(moreRows(container)).toEqual(["Changes", "Settings"]);
    act(() => facts.set(workspaceProjectFacts));
    expect(moreRows(container)).toEqual(["Library", "Changes", "Settings"]);
  });

  it("opens a tapped entry's page above More, so Back leads to More", async () => {
    const { container, title, button, openUnderMore } = renderPhoneWindow([subApps]);

    await openUnderMore("Library");
    expect(title()).toBe("Library");
    act(() => button("Back")?.click());
    expect(moreRows(container)).toContain("Library");
  });
});
