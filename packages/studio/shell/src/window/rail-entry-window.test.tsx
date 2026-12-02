// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { StudioHost } from "../engine/engine-words.ts";
import { defineFeature } from "../feature.ts";
import type { PlaceSlotProps } from "../points/frame.ts";
import { createShell } from "../shell.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { appWindowCommands, appWindowFor } from "./app-windows.ts";
import { mountFocusedWindow } from "./focused-window.tsx";
import type { PlaceListPageProps } from "./studio-page.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

let media: FakeMediaQueries;
let restoreMedia: () => void;
let element: HTMLDivElement;

beforeEach(() => {
  media = new FakeMediaQueries(1280);
  restoreMedia = media.install();
  element = document.createElement("div");
  document.body.append(element);
});

afterEach(() => {
  element.remove();
  restoreMedia();
});

/** Acme's runs, as the Runs list draws them: a row per run, and one agent of another sub-app. */
function RunsList({ open, setOpen }: PlaceSlotProps) {
  return (
    <nav aria-label="Runs list" data-open={open ?? ""}>
      <button type="button" className="r1" onClick={() => setOpen("r1")}>
        r1
      </button>
    </nav>
  );
}

/** The Runs page: its runs, and a link to a run's page and to an agent's, which Library holds. */
function RunsPage({ context, listInFrame }: PlaceListPageProps) {
  return (
    <section data-in-frame={String(listInFrame)}>
      <h1>Runs</h1>
      <button
        type="button"
        className="open-run"
        onClick={() => context.openItem?.({ kind: "run", hub: "acme", id: "r1" })}
      >
        Open run
      </button>
      <button
        type="button"
        className="open-agent"
        onClick={() => context.openItem?.({ kind: "agent", hub: "acme", id: "sorter" })}
      >
        Open agent
      </button>
    </section>
  );
}

function RunView() {
  return <h1>Run r1</h1>;
}

/** Runs with a rule that never holds, so its own window shows it all the same (line 42). */
const runsFeature = defineFeature({
  id: "runs",
  title: "Runs",
  register(studio) {
    studio.places.add({
      id: "runs",
      view: "RunsPage",
      load: async () => ({ RunsPage }),
      listColumn: { view: "RunsList", load: async () => ({ RunsList }) },
    });
    studio.rail.add({
      id: "runs",
      label: "Runs",
      icon: "runs",
      order: 50,
      holds: ["runs"],
      opens: "runs",
      shows: () => false,
    });
    studio.itemKinds.add({
      kind: "run",
      label: "Run",
      icon: "runs",
      place: "runs",
      open: { view: "RunView", load: async () => ({ RunView }) },
      tab: { describe: (item) => ({ label: `Run ${item.id}` }), exists: () => true },
    });
    studio.itemKinds.add({
      kind: "agent",
      label: "Agent",
      icon: "agents",
      place: "agents",
      open: { view: "RunView", load: async () => ({ RunView }) },
      tab: { describe: (item) => ({ label: `Agent ${item.id}` }), exists: () => true },
    });
  },
});

/** An Inbox with a focused app of its own, which wins over the generic window. */
const inboxFeature = defineFeature({
  id: "inbox",
  title: "Inbox",
  register(studio) {
    studio.rail.add({
      id: "inbox",
      label: "Inbox",
      icon: "inbox",
      order: 40,
      holds: ["inbox"],
      opens: "inbox",
      shows: () => true,
    });
    studio.focusedApps.add({
      id: "inbox",
      title: "Inbox",
      view: "InboxApp",
      load: async () => ({ InboxApp: () => <h1>The Inbox app</h1> }),
      panel: true,
    });
  },
});

function acmeShell() {
  return createShell({ features: [runsFeature, inboxFeature], timers: new FakeTimers() });
}

/** Waits until the window shows a page with this heading: its views load as modules do. */
async function untilShown(heading: string) {
  await vi.waitFor(async () => {
    await act(async () => undefined);
    expect(element.querySelector("main h1")?.textContent).toBe(heading);
  });
}

/** Draws Runs' own window on Acme; `sent` gets each key it sends Studio's window. */
function mountRuns() {
  return mountEntry("runs", "Runs");
}

/** Draws the own window labelled `label` on Acme, once it shows `heading`. */
async function mountEntry(label: string, heading: string, host?: StudioHost) {
  const shell = acmeShell();
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services, name: "Acme" });
  const content = appWindowFor(shell, label);
  if (content === undefined) throw new Error(`${label} has no window of its own.`);
  const sent: string[] = [];
  let mounted: ReturnType<typeof mountFocusedWindow> | undefined;
  await act(async () => {
    mounted = mountFocusedWindow(element, {
      shell,
      ...content,
      workspace,
      ...(host && { host }),
      language: "en",
      openStudio: () => undefined,
      openInMainWindow: (key) => sent.push(key),
    });
  });
  await untilShown(heading);
  return { sent, workspace, unmount: () => act(() => mounted?.unmount()) };
}

function click(selector: string) {
  const button = element.querySelector<HTMLElement>(selector);
  if (button === null) throw new Error(`Nothing matches ${selector}.`);
  return act(async () => button.click());
}

verifies("shell.rail-entry-window", () => {
  it("builds a window from the entry itself, and lets a feature's own focused app win", () => {
    const shell = acmeShell();

    expect(appWindowFor(shell, "runs")?.app).toMatchObject({ id: "runs", title: "Runs" });
    expect(appWindowFor(shell, "runs")?.entry?.id).toBe("runs");
    expect(appWindowFor(shell, "home")?.app.title).toBe("Home");
    expect(appWindowFor(shell, "inbox")?.entry).toBeUndefined();
    expect(appWindowFor(shell, "inbox")?.app.featureId).toBe("inbox");
    expect(appWindowFor(shell, "settings")).toBeUndefined();
    expect(appWindowFor(shell, "changes")).toBeUndefined();
    expect(appWindowFor(shell, "main")).toBeUndefined();
  });

  it("shows the entry's page and its list, with no rail or tabs, even while its rule doesn't hold", async () => {
    const runs = await mountRuns();

    expect(element.querySelector("main h1")?.textContent).toBe("Runs");
    expect(element.querySelector('nav[aria-label="Runs list"]')).not.toBeNull();
    expect(element.querySelector("[data-in-frame]")?.getAttribute("data-in-frame")).toBe("true");
    expect(element.querySelector('nav[aria-label="Apps"]')).toBeNull();
    expect(element.querySelector('[role="tablist"]')).toBeNull();
    expect(document.title).toBe("Runs · Acme · Halonic Runs");
    await runs.unmount();
  });

  it("draws Home's own window, whose entry the shell adds and no feature", async () => {
    const home = await mountEntry("home", "Home");

    expect(element.querySelector('nav[aria-label="Apps"]')).toBeNull();
    expect(element.querySelector('[data-rail-entry-window="home"]')).not.toBeNull();
    await home.unmount();
  });

  // jsdom lays nothing out, so the test checks the classes that make the page scroll in the
  // panel; `e2e/home-window.spec.ts` scrolls a real one with the window kept still (HAL-22735).
  // `relative` places a part's absolute children, such as MonthBars' `sr-only` text, against the
  // scroller, not the window, so they never make the window taller (HAL-22787).
  it("scrolls the entry's page inside its panel, not the window", async () => {
    const home = await mountEntry("home", "Home");

    const scroller = element.querySelector("main > [data-rail-entry-page]");
    expect([...(scroller?.classList ?? [])]).toEqual(
      expect.arrayContaining(["relative", "min-h-0", "flex-1", "overflow-y-auto"]),
    );
    expect(scroller?.querySelector("h1")?.textContent).toBe("Home");
    await home.unmount();
  });

  // HAL-22697: as Studio's window's list column, 34% of the window, 180 to 380px.
  it("gives the entry's list the width Studio's window gives its list column", async () => {
    const runs = await mountRuns();

    const list = element.querySelector<HTMLElement>("[data-rail-entry-list]");
    // jsdom's window is 1024px wide.
    expect(list?.style.width).toBe("348px");
    await runs.unmount();
  });

  it("opens an item of its own sub-app in the window, and one of another in Studio's window", async () => {
    const runs = await mountRuns();

    await click(".open-agent");
    expect(runs.sent).toEqual(["agent/acme/sorter"]);
    expect(element.querySelector("main h1")?.textContent).toBe("Runs");

    await click(".open-run");
    await untilShown("Run r1");
    expect(runs.sent).toEqual(["agent/acme/sorter"]);
    await runs.unmount();
  });

  it("offers the palette an Open … in new window only for Messenger and Inbox (HAL-22694)", () => {
    const shell = acmeShell();
    const opened: string[] = [];
    const entries = shell.contributions.rail.shown({
      kind: "workspace-project",
      hasItems: true,
      hasCodeFolderInside: false,
      git: "repository",
      runsRecorded: true,
      waitingCount: 0,
    });

    const commands = appWindowCommands(entries, (id) => opened.push(id));
    for (const command of commands) void command.run({} as never);

    expect(commands.map((command) => command.title)).toEqual(["Open Inbox in new window"]);
    expect(opened).toEqual(["inbox"]);
  });
});

verifies("shell.phone-shortcut", () => {
  it("runs Home alone on the served page edge to edge on a phone, under its own visible heading", async () => {
    media.resize(390, 844);
    const home = await mountEntry("home", "Home", "served");

    const frame = element.querySelector("[data-focused-app]");
    expect(frame?.className.split(" ")).not.toContain("p-2");
    expect(frame?.className.split(" ")).toContain("bg-surface");
    const panel = element.querySelector('[data-rail-entry-window="home"] main');
    expect(panel?.className.split(" ")).not.toEqual(
      expect.arrayContaining(["rounded-lg", "border"]),
    );
    expect(element.querySelector("main h1")?.className.split(" ")).not.toContain("sr-only");
    await home.unmount();
  });

  it("keeps the frame and the framed panel on the served page from 600px wide", async () => {
    const home = await mountEntry("home", "Home", "served");

    expectFramed();
    await home.unmount();
  });

  it("keeps the frame and the framed panel in the desktop app's window narrowed to 390px", async () => {
    media.resize(390, 844);
    const home = await mountEntry("home", "Home");

    expectFramed();
    expect(element.querySelector("[data-focused-app]")?.className.split(" ")).toContain(
      "bg-app-frame",
    );
    expect(element.querySelector("main h1")?.className.split(" ")).toContain("sr-only");
    await home.unmount();
  });

  function expectFramed() {
    expect(element.querySelector("[data-focused-app]")?.className.split(" ")).toContain("p-2");
    const panel = element.querySelector('[data-rail-entry-window="home"] main');
    expect(panel?.className.split(" ")).toEqual(expect.arrayContaining(["rounded-lg", "border"]));
  }
});
