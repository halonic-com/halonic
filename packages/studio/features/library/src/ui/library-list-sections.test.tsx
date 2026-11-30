// @vitest-environment jsdom

import {
  createShell,
  defineFeature,
  type ServiceKey,
  StudioWindow,
  StudioWorkspace,
  tabHistory,
} from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type ConnectorStatusHost, ConnectorStatusHostService } from "../connector-status-host.ts";
import { libraryFeature } from "../feature.ts";
import { type LibraryItemsHost, LibraryItemsHostService } from "../library-items-host.ts";
import { type LibraryTabMemory, LibraryTabMemoryService } from "../library-tab-memory.ts";
import { render, unmountAll } from "../test-support/render.tsx";

const original = { matchMedia: window.matchMedia };

// The Library place loads lazily; import it up front under the hook's longer limit, as
// connector-page-back-link.test.tsx does, so a busy CI machine doesn't time the test out.
beforeAll(async () => {
  await import("./library-place.tsx");
}, 60_000);

// No `(width < Npx)` query matches: the window is a wide desktop one, which draws the list column.
beforeEach(() => {
  window.matchMedia = ((query: string) =>
    ({
      media: query,
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

afterEach(() => {
  unmountAll();
  window.matchMedia = original.matchMedia;
});

const statusHost: ConnectorStatusHost = {
  list: async () => [],
  refusals: async () => [],
  waiting: async () => [],
  subscribe: () => () => {},
};

const itemsHost: LibraryItemsHost = {
  list: async () => ({ hubs: [] }),
  remove: async () => ({ undo: async () => {} }),
  readFile: async () => "",
  subscribe: () => () => {},
};

const tabMemory: LibraryTabMemory = { get: () => undefined, set: () => {} };

const heldPlaces = ["Agents", "Workflows", "Routines"] as const;

/** A page for a place the Library holds; in the Studio, the Agents feature and others add them. */
function HeldPage() {
  return <h1 className="held-page">Held</h1>;
}

/** The real Library feature, with Agents, Workflows and Routines added beside it. */
function renderWindow() {
  const hostFeature = defineFeature({
    id: "library-host",
    title: "Library host",
    provides: [ConnectorStatusHostService, LibraryItemsHostService, LibraryTabMemoryService],
    register(studio) {
      studio.services.provide(ConnectorStatusHostService, () => statusHost);
      studio.services.provide(LibraryItemsHostService, () => itemsHost);
      studio.services.provide(LibraryTabMemoryService, () => tabMemory);
    },
  });
  const heldFeature = defineFeature({
    id: "held-places",
    title: "Held places",
    register(studio) {
      for (const id of ["agents", "workflows", "routines"] as const) {
        studio.places.add({ id, view: "HeldPage", load: async () => ({ HeldPage }) });
      }
    },
  });
  const shell = createShell({ features: [hostFeature, libraryFeature, heldFeature] });
  const provided = new Map<string, unknown>();
  const services = {
    provide<Service>(key: ServiceKey<Service>, service: Service): Service {
      provided.set(key.name, service);
      return service;
    },
    get<Service>(key: ServiceKey<Service>): Service {
      return provided.get(key.name) as Service;
    },
    has: (key: ServiceKey<unknown>) => provided.has(key.name),
  };
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services });
  const container = render(
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
    />,
  );
  return { container, workspace };
}

/** Lets the lazily loaded views arrive. */
async function settle() {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

/** The rows below the Library's list in the window's list column. */
function sectionRows(container: HTMLElement): HTMLAnchorElement[] {
  return [
    ...container.querySelectorAll<HTMLAnchorElement>(
      '[data-place-list="library"] [data-place-sections] a',
    ),
  ];
}

/** Every link anywhere in the window whose text is `name`. */
function linksNamed(container: HTMLElement, name: string): number {
  return [...container.querySelectorAll("a")].filter(
    (link) => link.textContent?.trim().startsWith(name) === true,
  ).length;
}

verifies("shell.list-column-sections", () => {
  it("shows Agents, Workflows and Routines as rows below the Library's list, each once in the window", async () => {
    const { container, workspace } = renderWindow();
    act(() => workspace.tabs.openHere({ key: "library", title: "Library" }));
    await settle();

    const rows = sectionRows(container).map((row) => row.textContent?.trim());
    for (const name of heldPlaces) {
      expect(rows.some((row) => row?.startsWith(name))).toBe(true);
      expect(linksNamed(container, name)).toBe(1);
    }
    // Wait for the Library's page, so no import is still running when the file's environment goes.
    expect(container.querySelector("main h1")?.textContent).toBe("Library");
  });

  it("keeps the Library's list beside Agents and marks the Agents row", async () => {
    const { container, workspace } = renderWindow();
    act(() => workspace.tabs.openHere({ key: "library", title: "Library" }));
    await settle();

    const agents = sectionRows(container).find((row) => row.textContent?.includes("Agents"));
    act(() => agents?.click());
    await settle();

    expect(tabHistory(workspace.tabs.active).at(-1)?.key).toBe("agents");
    expect(container.querySelector(".held-page")).not.toBeNull();
    const marked = sectionRows(container).find(
      (row) => row.getAttribute("aria-current") === "page",
    );
    expect(marked?.textContent).toContain("Agents");
    expect(linksNamed(container, "Agents")).toBe(1);
  });
});
