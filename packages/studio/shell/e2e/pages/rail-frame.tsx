import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { defineFeature } from "../../src/feature.ts";
import type { PlaceSlotProps } from "../../src/points/frame.ts";
import type { HomeContentPaneProps, HomeListColumnProps } from "../../src/points/home.ts";
import { createShell } from "../../src/shell.ts";
import { MapTarget } from "../../src/test-support/map-target.ts";
import type { PlaceListPageProps } from "../../src/window/studio-page.tsx";
import { StudioWindow } from "../../src/window/studio-window.tsx";
import { StudioWorkspace } from "../../src/window/studio-workspace.ts";

/**
 * The real Studio window with a few rail entries besides the shell's Home and Settings, so the
 * rail's spacing and the title bar's mark can be measured against the approved mockup (v26 on
 * HAL-20617, HAL-20946). jsdom draws nothing, so a real browser measures the boxes.
 * `?place=changes` opens on a place with its own list column (HAL-21050); `?home=chats` gives Home
 * a feature's view, whose list the window draws in that column too (HAL-21059); `&chats=many` gives
 * it more chats than the column is tall; `?windows` lets Messenger and Inbox open a window of their
 * own, so their rail entries have a menu (HAL-22735).
 */
const placesFeature = defineFeature({
  id: "acme-places",
  title: "Acme places",
  register(studio) {
    studio.rail.add({
      id: "library",
      label: "Library",
      icon: "library",
      order: 10,
      holds: ["library"],
      opens: "library",
      shows: () => true,
    });
    studio.places.add({
      id: "changes",
      view: "ChangesPage",
      load: async () => ({ ChangesPage }),
      listColumn: { view: "ChangesList", load: async () => ({ ChangesList }) },
    });
    studio.rail.add({
      id: "inbox",
      label: "Inbox",
      icon: "inbox",
      order: 20,
      holds: ["inbox"],
      opens: "inbox",
      shows: () => true,
    });
    // Runs and Changes have inner marks, which must read in dark while selected (HAL-21085).
    studio.rail.add({
      id: "runs",
      label: "Runs",
      icon: "runs",
      order: 30,
      holds: ["runs"],
      opens: "runs",
      shows: () => true,
    });
    studio.rail.add({
      id: "changes",
      label: "Changes",
      icon: "changes",
      order: 40,
      holds: ["changes"],
      opens: "changes",
      shows: () => true,
    });
    // The longest name, which must fit the rail at a tablet's width (`shell.rail-tablet`). After
    // Changes, so Home, Library and Inbox stay next to each other.
    studio.rail.add({
      id: "messenger",
      label: "Messenger",
      icon: "messenger",
      order: 50,
      holds: ["messenger"],
      opens: "messenger",
      shows: () => true,
    });
  },
});

/** The place's own list: a few changes, one row each. */
function ChangesList({ setOpen }: PlaceSlotProps) {
  return (
    <nav aria-label="Changes list" data-changes-list="">
      {["Instructions", "Sorting skill", "Support reply"].map((name) => (
        <button key={name} type="button" onClick={() => setOpen(name)}>
          {name}
        </button>
      ))}
    </nav>
  );
}

/** The place's page: the open change, and its own list only while the window doesn't draw it. */
function ChangesPage(props: PlaceListPageProps) {
  return (
    <div className="flex min-w-0 flex-1">
      {props.listInFrame ? null : <ChangesList {...props} />}
      <h1>{props.open ?? "Changes"}</h1>
    </div>
  );
}

/** Home's list as a feature draws it: a few chats, one row each. */
function ChatsList({ setOpen }: HomeListColumnProps) {
  return (
    <nav aria-label="Chats" data-chats-list="" className="flex flex-col">
      {chatNames.map((name) => (
        <button
          key={name}
          type="button"
          className="h-8 shrink-0 text-start"
          onClick={() => setOpen(name)}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}

/** Home's content pane as a feature draws it: the open chat, else Home's sections. */
function ChatsPane({ open, sections }: HomeContentPaneProps) {
  return <div data-chats-pane="">{open === undefined ? sections : <h1>{open}</h1>}</div>;
}

const homeViewFeature = defineFeature({
  id: "acme-home",
  title: "Acme home",
  register(studio) {
    studio.home.setView({
      listColumn: { view: "ChatsList", load: async () => ({ ChatsList }) },
      contentPane: { view: "ChatsPane", load: async () => ({ ChatsPane }) },
    });
  },
});

const asked = new URLSearchParams(location.search);
const chatNames =
  asked.get("chats") === "many"
    ? Array.from({ length: 60 }, (_, index) => `Chat ${index + 1}`)
    : ["Triage", "Digest"];
const shell = createShell({
  features: asked.get("home") === "chats" ? [placesFeature, homeViewFeature] : [placesFeature],
});
const services = new MapTarget();
shell.services.instantiate(services);
const workspace = new StudioWorkspace({ toasts: shell.toasts, services, name: "Acme" });
if (asked.get("place") === "changes") {
  workspace.tabs.openHere({ key: "changes", title: "Changes" });
}

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page needs its #root element (rail-frame.html).");
}
createRoot(root).render(
  <StrictMode>
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
      openAppWindow={asked.has("windows") ? () => undefined : undefined}
    />
  </StrictMode>,
);
