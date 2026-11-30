// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { type ShownPlace, type SidebarPlace, showPlace } from "../points/frame.ts";
import { homeRailEntry, type RailEntry, settingsRailEntry } from "../points/rail.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { MorePage } from "./more-page.tsx";

afterEach(() => {
  unmountAll();
});

const acme = { name: "Acme", folder: "~/Work/acme" };

const places = [
  showPlace("home", undefined),
  showPlace("inbox", { mark: "count", value: 3, spoken: "3 waiting" }),
  showPlace("agents", undefined),
  showPlace("workflows", undefined),
  showPlace("runs", { mark: "running", value: 1, spoken: "1 running" }),
  showPlace("changes", { mark: "count", value: 4, spoken: "4 to review" }),
];

function renderMore(
  shown: readonly ShownPlace[] = places,
  badge?: string,
  withSwitcher = true,
  withSettings = false,
) {
  const opened: SidebarPlace[] = [];
  let settingsOpens = 0;
  let workspacePicks = 0;
  const switcher = {
    workspace: acme,
    onChange: () => {
      workspacePicks += 1;
    },
  };
  const container = render(
    <MorePage
      switcher={withSwitcher ? switcher : undefined}
      places={shown}
      onSettings={
        withSettings
          ? () => {
              settingsOpens += 1;
            }
          : undefined
      }
      onOpen={(place) => opened.push(place)}
      badge={badge === undefined ? undefined : <button type="button">{badge}</button>}
    />,
  );
  const rows = [...container.querySelectorAll("tr")];
  const row = (title: string) => rows.find((tr) => tr.textContent?.includes(title)) as Element;
  return {
    container,
    rows,
    row,
    opened,
    workspacePicks: () => workspacePicks,
    settingsOpens: () => settingsOpens,
  };
}

function tap(element: Element): void {
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

verifies("shell.more-page", () => {
  it("starts with the switcher row, named for the workspace, and passes its tap on", () => {
    const { container, workspacePicks } = renderMore();
    const switcher = container.querySelector("button") as HTMLButtonElement;

    expect(switcher.getAttribute("aria-label")).toBe("Workspace: Acme. Change workspace");
    const folder = document.getElementById(switcher.getAttribute("aria-describedby") ?? "");
    expect(folder?.textContent).toBe("~/Work/acme");
    expect(switcher.textContent).toContain("Acme");
    expect(switcher.textContent).toContain("~/Work/acme");
    tap(switcher);
    expect(workspacePicks()).toBe(1);
  });

  it("cuts a long folder in the middle, so the row ends in the folder's own name", () => {
    const folder = "C:\\Users\\Sam Jansen\\OneDrive - Acme BV\\Documents\\Acme sample"; // leak-guard: allow absolute-path made-up Windows paths for the test
    const container = render(
      <MorePage
        switcher={{ workspace: { name: "Acme", folder }, onChange: () => undefined }}
        places={places}
        onOpen={() => undefined}
      />,
    );
    const switcher = container.querySelector("button") as HTMLButtonElement;

    expect(switcher.textContent).toBe(`AAcme${folder}`);
    const end = switcher.querySelector(".shrink-0.whitespace-pre-wrap");
    expect(end?.textContent).toBe("\\Documents\\Acme sample");
  });

  it("lists only the places under More that were added, in the sidebar's order", () => {
    const { rows, container } = renderMore();

    expect(rows.map((tr) => tr.querySelector("[role=gridcell]")?.textContent)).toEqual([
      "Agents",
      "Workflows",
      expect.stringContaining("Changes"),
    ]);
    expect(container.querySelector('[role="grid"]')?.getAttribute("aria-label")).toBe("More");
  });

  it("shows a place's count in place of the chevron", () => {
    const { row } = renderMore();

    expect(row("Changes").textContent).toContain("4");
    expect(row("Changes").querySelector("svg path[d^='M6 3.5']")).toBeNull();
    expect(row("Agents").querySelector("svg path[d^='M6 3.5']")).not.toBeNull();
  });

  it("passes a tapped place on", () => {
    const { row, opened } = renderMore();

    tap(row("Workflows").querySelector("[role=gridcell]") as Element);
    expect(opened).toEqual(["workflows"]);
  });

  it("shows a header badge on its own line, outside the switcher's button", () => {
    const { container } = renderMore(places, "Sample answers");
    const [switcher, badge] = [...container.querySelectorAll("button")];

    expect(badge?.textContent).toBe("Sample answers");
    expect(switcher?.contains(badge as Node)).toBe(false);
  });

  it("stretches each badge line across the page, so its divider runs full width like the rest", () => {
    // jsdom has no layout: a column with the default stretch is what gives the line its width.
    const { container } = renderMore(places, "Sample answers");
    const line = [...container.querySelectorAll("button")][1]?.parentElement;

    expect(line?.classList.contains("flex-col")).toBe(true);
    expect(line?.className).not.toMatch(/\bitems-(center|start|end)\b/);
  });

  it("with only Home added, shows the switcher and the footer line, with no list", () => {
    const { container } = renderMore([showPlace("home", undefined)]);

    expect(container.querySelector('[role="grid"]')).toBeNull();
    expect(container.textContent).toContain("Editing workflows is easier on a computer.");
    expect(container.querySelector("h1")?.textContent).toBe("More");
  });

  it("in the desktop app, points at a wider window instead of a computer", () => {
    const container = render(<MorePage inDesktopApp places={places} onOpen={() => undefined} />);

    expect(container.textContent).toContain("Editing workflows is easier in a wider window.");
    expect(container.textContent).not.toContain("on a computer");
  });

  it("shows no switcher row until the app has a workspace picker", () => {
    const { container } = renderMore(places, undefined, false);

    expect(container.querySelector('button[aria-label^="Workspace:"]')).toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("More");
    expect(container.textContent).toContain("Editing workflows is easier on a computer.");
  });
});

function entry(id: RailEntry["id"], label: string): RailEntry {
  return { id, label, icon: id, order: 10, holds: [id], opens: id, shows: () => true };
}

/** The rail of a workspace project with a code folder inside, as `rail.shown` orders it. */
const rail: readonly RailEntry[] = [
  homeRailEntry,
  entry("code", "Code"),
  { ...entry("library", "Library"), holds: ["library", "agents", "workflows"] },
  entry("messenger", "Messenger"),
  entry("inbox", "Inbox"),
  entry("runs", "Runs"),
  entry("changes", "Changes"),
  settingsRailEntry,
];

/** The More page as the window draws it, with the rail's shown entries. */
function renderRailMore(entries: readonly RailEntry[] = rail, withSettings = false) {
  const opened: string[] = [];
  const container = render(
    <MorePage
      places={places}
      onOpen={(place) => opened.push(`place ${place}`)}
      rail={{ shown: entries, every: rail, onOpen: (tapped) => opened.push(tapped.id) }}
      onSettings={withSettings ? () => opened.push("settings") : undefined}
    />,
  );
  const rows = [...container.querySelectorAll("tr")];
  const titles = () => rows.map((tr) => tr.querySelector("[role=gridcell]")?.textContent);
  const row = (title: string) => rows.find((tr) => tr.textContent?.includes(title)) as Element;
  return { titles, row, opened };
}

// HAL-20673 rail flows, line 44: More lists the other shown entries in rail order, Settings last.
verifies("shell.more-page", () => {
  it("with the rail, lists the shown entries the bottom navigation doesn't have, in the rail's order", () => {
    const { titles } = renderRailMore();

    // Agents and Workflows are places Library's entry holds, so they are in Library's list.
    expect(titles()).toEqual(["Code", "Library", expect.stringContaining("Changes")]);
  });

  it("leaves out an entry the rail doesn't show for the open folder", () => {
    const codeFolder = rail.filter((shown) => shown.id !== "library" && shown.id !== "messenger");

    expect(renderRailMore(codeFolder).titles()).toEqual([
      "Code",
      expect.stringContaining("Changes"),
    ]);
  });

  it("leaves out an entry that opens no page yet", () => {
    const noPage: RailEntry = { ...entry("library", "Library"), opens: undefined };
    const withoutPage = [homeRailEntry, noPage, settingsRailEntry];

    expect(renderRailMore(withoutPage).titles()).toEqual([]);
  });

  it("shows the count of the place an entry opens in place of the chevron", () => {
    const { row } = renderRailMore();

    expect(row("Changes").textContent).toContain("4");
    expect(row("Changes").querySelector("svg path[d^='M6 3.5']")).toBeNull();
    expect(row("Library").querySelector("svg path[d^='M6 3.5']")).not.toBeNull();
  });

  it("passes a tapped entry on, a place's and one that is no place alike", () => {
    const { row, opened } = renderRailMore();

    tap(row("Library").querySelector("[role=gridcell]") as Element);
    tap(row("Code").querySelector("[role=gridcell]") as Element);
    expect(opened).toEqual(["library", "code"]);
  });

  it("keeps a place no entry holds after the entries, so none is out of reach", () => {
    const opened: string[] = [];
    const withoutLibrary = rail.filter((shown) => shown.id !== "library");
    const container = render(
      <MorePage
        places={places}
        onOpen={(place) => opened.push(`place ${place}`)}
        rail={{ shown: withoutLibrary, every: withoutLibrary, onOpen: () => undefined }}
      />,
    );
    const rows = [...container.querySelectorAll("tr")];

    // No entry holds Agents and Workflows here, as no feature added Library's.
    expect(rows.map((tr) => tr.querySelector("[role=gridcell]")?.textContent)).toEqual([
      "Code",
      expect.stringContaining("Changes"),
      "Agents",
      "Workflows",
    ]);
    tap(rows[2]?.querySelector("[role=gridcell]") as Element);
    expect(opened).toEqual(["place agents"]);
  });

  it("ends the rail's entries with Settings, as the rail does", () => {
    const { titles, row, opened } = renderRailMore(rail, true);

    expect(titles().at(-1)).toBe("Settings");
    expect(titles()).toHaveLength(4);
    tap(row("Settings").querySelector("[role=gridcell]") as Element);
    expect(opened).toEqual(["settings"]);
  });

  it("without the rail, lists the places under More as before, the ones an entry would hold too", () => {
    const opened: string[] = [];
    const container = render(
      <MorePage places={places} onOpen={(place) => opened.push(`place ${place}`)} />,
    );
    const rows = [...container.querySelectorAll("tr")];

    // No Code or Library row, and Agents and Workflows stay rows of More itself.
    expect(rows.map((tr) => tr.querySelector("[role=gridcell]")?.textContent)).toEqual([
      "Agents",
      "Workflows",
      expect.stringContaining("Changes"),
    ]);
    tap(rows[0]?.querySelector("[role=gridcell]") as Element);
    expect(opened).toEqual(["place agents"]);
  });
});

verifies("shell.settings-list-page", () => {
  it("ends the list with a Settings row when the window can open Settings, and passes its tap on", () => {
    const { rows, row, opened, settingsOpens } = renderMore(places, undefined, true, true);

    expect(rows.map((tr) => tr.querySelector("[role=gridcell]")?.textContent).at(-1)).toBe(
      "Settings",
    );
    expect(row("Settings").querySelector("svg")).not.toBeNull();
    act(() => {
      row("Settings")
        .querySelector("[role=gridcell]")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(settingsOpens()).toBe(1);
    expect(opened).toEqual([]);
  });

  it("has no Settings row when the window can't open Settings", () => {
    const { rows } = renderMore();

    expect(rows.some((tr) => tr.textContent?.includes("Settings"))).toBe(false);
  });
});
