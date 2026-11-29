// @vitest-environment jsdom
import type { LibraryItemKind } from "@halonicjs/app";
import { PresentationProvider } from "@halonicjs/studio-kit";
import { listColumnClass } from "@halonicjs/studio-kit/list-column";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { libraryFeature } from "../feature.ts";
import { type LibraryItemsHost, LibraryItemsHostService } from "../library-items-host.ts";
import { LibraryTabMemoryService } from "../library-tab-memory.ts";
import { requestLibraryTab } from "../library-tab-request.ts";
import { requestNewConnector } from "../new-connector-request.ts";
import { LibraryPlaceInTab } from "../test-support/library-place-in-tab.tsx";
import { render, unmountAll } from "../test-support/render.tsx";
import { LibraryListColumn, LibraryPlace } from "./library-place.tsx";

afterEach(unmountAll);

const noUsage = { agents: [], hubs: [], routines: [], collections: [] };

/** A workspace with one skill, "Acme refunds", last on `kept`. */
function contextOf(kept?: LibraryItemKind): {
  context: WorkspaceContext;
  remembered: ReturnType<typeof vi.fn>;
} {
  const host: LibraryItemsHost = {
    list: async (kind) => ({
      hubs:
        kind === "skill"
          ? [
              {
                id: "acme",
                name: "acme",
                entries: [{ id: "refunds", name: "Acme refunds", usage: noUsage }],
              },
            ]
          : [],
    }),
    remove: async () => ({ undo: async () => {} }),
    readFile: async () => "",
    subscribe: () => () => {},
  };
  const remembered = vi.fn();
  const provided = new Map<unknown, unknown>([
    [LibraryItemsHostService, host],
    [LibraryTabMemoryService, { get: () => kept, set: remembered }],
  ]);
  const services = {
    get: (key: unknown) => provided.get(key),
    find: (key: unknown) => provided.get(key),
  };
  return { context: { services } as unknown as WorkspaceContext, remembered };
}

async function settled(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The Library in a desktop tab, with the window drawing its list column or not. */
async function show(context: WorkspaceContext, listInFrame: boolean): Promise<HTMLElement> {
  const root = render(
    <PresentationProvider presentation="desktop">
      <LibraryPlaceInTab context={context} listInFrame={listInFrame} />
    </PresentationProvider>,
  );
  await settled();
  return root;
}

/** The window's list column, outside the tab's page. */
function windowColumn(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>("[data-place-list]");
}

/** The tab's page. */
function tabPage(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>("[data-tab-page]");
}

function chip(within: HTMLElement | null, name: string): HTMLInputElement | undefined {
  const chips = within?.querySelectorAll<HTMLInputElement>(
    '[aria-label="Library"] input[type="radio"]',
  );
  return [...(chips ?? [])].find((each) => each.closest("label")?.textContent?.includes(name));
}

verifies("library.list-column", () => {
  it("adds the Library's list as the place's list column, for the window to draw", () => {
    const added: { id: string; listColumn?: { view: string } }[] = [];
    const nothing = () => undefined;
    const studio = new Proxy(
      { places: { add: (place: { id: string }) => added.push(place) } },
      {
        get: (target, name) =>
          name === "places" ? target.places : new Proxy({}, { get: () => nothing }),
      },
    );
    libraryFeature.register(studio as never);
    expect(added).toEqual([
      expect.objectContaining({
        id: "library",
        listColumn: expect.objectContaining({ view: "LibraryListColumn" }),
      }),
    ]);
  });

  it("leaves one list column: the window's holds the list, and the page is the content pane alone", async () => {
    const root = await show(contextOf().context, true);
    expect(root.querySelectorAll('[data-pane="list"]')).toHaveLength(1);
    const list = windowColumn(root)?.querySelector<HTMLElement>('[data-pane="list"]');
    expect(list?.textContent).toContain("Acme refunds");
    // The window's column sets the width, so the list brings none of its own.
    expect(list?.className.split(" ")).not.toEqual(
      expect.arrayContaining(listColumnClass.split(" ")),
    );
    expect(list?.className.split(" ")).toContain("overflow-y-auto");
    expect(tabPage(root)?.querySelector('[data-pane="list"]')).toBeNull();
    expect(tabPage(root)?.textContent).not.toContain("Acme refunds");
    const pane = tabPage(root)?.querySelector('[data-pane="content"]');
    expect(pane?.querySelector("h2")?.textContent).toBe("Skills");
    expect(pane?.textContent).toContain(
      "Instructions your agents can pick up when a task calls for them.",
    );
  });

  it('gives the page its one h1 "Library", for screen readers, and the list column an h2', async () => {
    const root = await show(contextOf().context, true);
    const headings = [...root.querySelectorAll("h1")];
    expect(headings.map((heading) => heading.textContent)).toEqual(["Library"]);
    expect(tabPage(root)?.contains(headings[0] ?? null)).toBe(true);
    expect(headings[0]?.className).toBe("sr-only");
    const title = windowColumn(root)?.querySelector("h2");
    expect(title?.textContent).toBe("Library");
  });

  it("names in the page the kind picked in the window's list column, and remembers it", async () => {
    const { context, remembered } = contextOf();
    const root = await show(context, true);
    act(() => chip(windowColumn(root), "Knowledge")?.click());
    await settled();
    const pane = tabPage(root)?.querySelector('[data-pane="content"]');
    expect(pane?.getAttribute("aria-label")).toBe("Knowledge");
    expect(pane?.querySelector("h2")?.textContent).toBe("Knowledge");
    expect(pane?.textContent).toContain("Documents your agents can search.");
    expect(chip(windowColumn(root), "Knowledge")?.checked).toBe(true);
    expect(remembered).toHaveBeenCalledWith("knowledge");
  });

  it("opens both on the kind the workspace was last on", async () => {
    const root = await show(contextOf("collection").context, true);
    expect(chip(windowColumn(root), "Collections")?.checked).toBe(true);
    expect(tabPage(root)?.querySelector("h2")?.textContent).toBe("Collections");
  });

  it("draws the list in the page itself where the window draws none, as under 900px", async () => {
    const root = await show(contextOf().context, false);
    expect(windowColumn(root)).toBeNull();
    const list = root.querySelector<HTMLElement>('[data-pane="list"]');
    expect(list?.className.split(" ")).toEqual(expect.arrayContaining(listColumnClass.split(" ")));
    expect(list?.querySelector("h1")?.textContent).toBe("Library");
    expect(list?.textContent).toContain("Acme refunds");
    expect(root.querySelector('[data-pane="content"] h2')?.textContent).toBe("Skills");
  });

  // The window keeps the Library's list beside Agents, Workflows and Routines
  // (`shell.list-column-sections`), where a pick in the list opens the Library's page: the list
  // naming its kind on its own pulled the tab back to the Library (HAL-21062).
  it("picks nothing on its own beside another place's page, and still shows the kind last used", async () => {
    const setOpen = vi.fn();
    const root = render(
      <PresentationProvider presentation="desktop">
        <LibraryListColumn
          context={contextOf("collection").context}
          open={undefined}
          setOpen={setOpen}
        />
      </PresentationProvider>,
    );
    await settled();
    expect(setOpen).not.toHaveBeenCalled();
    expect(chip(root, "Collections")?.checked).toBe(true);
    act(() => chip(root, "Knowledge")?.click());
    expect(setOpen).toHaveBeenCalledWith("knowledge");
  });

  // The window draws its list column before the tab's page, so the list takes a request first:
  // the page naming the tab's kind after it put the remembered kind back (review of #7142).
  it("opens both on the kind a command asked for before the Library drew, not the one remembered", async () => {
    requestLibraryTab("connector");
    const { context, remembered } = contextOf("skill");
    const root = await show(context, true);
    expect(chip(windowColumn(root), "Connectors")?.checked).toBe(true);
    expect(tabPage(root)?.querySelector("h2")?.textContent).toBe("Connectors");
    expect(remembered).toHaveBeenCalledWith("connector");
  });

  it("opens both on Connectors for a new connector asked for before the Library drew", async () => {
    requestNewConnector({});
    const root = await show(contextOf("skill").context, true);
    expect(chip(windowColumn(root), "Connectors")?.checked).toBe(true);
    expect(tabPage(root)?.querySelector("h2")?.textContent).toBe("Connectors");
  });

  // A tab that names no kind keeps the one it opened on, whatever another tab picks later.
  it.each([
    ["beside the window's list column", true],
    ["drawing its own list", false],
  ])(
    "names the remembered kind for a tab that names none, the page %s",
    async (_where, listInFrame) => {
      const setOpen = vi.fn();
      render(
        <PresentationProvider presentation="desktop">
          <LibraryPlace
            context={contextOf("collection").context}
            open={undefined}
            setOpen={setOpen}
            listInFrame={listInFrame}
          />
        </PresentationProvider>,
      );
      await settled();
      expect(setOpen).toHaveBeenCalledWith("collection");
    },
  );
});
