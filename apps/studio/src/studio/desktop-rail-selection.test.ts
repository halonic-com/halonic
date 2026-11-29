import { createShell, type FolderFacts, selectedRailEntry } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { desktopFeatures } from "./desktop-features.ts";

/** A folder for which every entry shows. */
const everyEntry: FolderFacts = {
  kind: "workspace-project",
  hasItems: true,
  hasCodeFolderInside: true,
  git: "repository",
  runsRecorded: true,
  waitingCount: 0,
};

const shell = createShell({ ...desktopFeatures, host: "desktop-app", platform: "windows" });
const entries = shell.contributions.rail.shown(everyEntry);
const placeOfKind = (kind: string) => shell.contributions.itemKinds.get(kind)?.place;

/** The item kind of a tab key `kind/hub/id`, or `undefined` for a place's key such as `inbox`. */
function itemKindOf(key: string): string | undefined {
  const [kind, hub, ...id] = key.split("/");
  return hub === undefined || id.length === 0 ? undefined : kind;
}

function entryFor(key: string) {
  return selectedRailEntry(entries, { key, title: key }, placeOfKind);
}

verifies("studio.desktop-rail-selection", () => {
  describe("places", () => {
    it.each([
      ["home", "home"],
      ["library", "library"],
      ["agents", "library"],
      ["workflows", "library"],
      ["routines", "library"],
      ["overview", "messenger"],
      ["team", "messenger"],
      ["inbox", "inbox"],
      ["runs", "runs"],
      ["changes", "changes"],
      ["pull-requests", "changes"],
    ])("puts %s in %s", (key, expected) => {
      expect(entryFor(key)).toBe(expected);
    });
  });

  describe("items", () => {
    it.each([
      ["agent/acme/sorter", "library"],
      ["workflow/acme/reply", "library"],
      ["routine/acme/nightly", "library"],
      ["skill/acme/summarise", "library"],
      ["knowledge/acme/handbook", "library"],
      ["collection/acme/invoices", "library"],
      ["connector/acme/mail", "library"],
      ["run/run-1", "runs"],
      ["run-file/run-1/out.txt", "runs"],
      ["code/workspace/files", "code"],
      ["file/workspace/src/index.ts", "code"],
    ])("puts %s in %s", (key, expected) => {
      expect(entryFor(key)).toBe(expected);
    });
  });

  it("puts the Search page in no entry", () => {
    expect(entryFor("search:invoices")).toBeUndefined();
  });

  it("opens only pages a desktop feature or the shell adds as a place, a feature as an item kind, or the entry brings itself", () => {
    const places = new Set<string>(shell.contributions.places.list().map((place) => place.id));
    // A page an entry brings for its own key (`shell.rail-entry-page`), as Messenger's.
    const brought = (key: string) => shell.contributions.rail.page(key) !== undefined;
    const opened = entries.flatMap((entry) => (entry.opens === undefined ? [] : [entry.opens]));
    expect(opened.length).toBeGreaterThan(0);
    for (const key of opened) {
      const kind = itemKindOf(key);
      if (kind !== undefined) expect(shell.contributions.itemKinds.get(kind)).toBeDefined();
      else if (!brought(key)) expect(places).toContain(key);
    }
  });

  it("opens Messenger's page, which its entry brings with its list column, from the Messenger entry", () => {
    expect(entries.find((entry) => entry.id === "messenger")?.opens).toBe("messenger");
    expect(shell.contributions.places.list().map((place) => place.id)).not.toContain("messenger");
    expect(shell.contributions.rail.page("messenger")?.listColumn).toBeDefined();
    expect(entryFor("messenger")).toBe("messenger");
  });

  it("opens Code's page, an item kind Files adds, from the Code entry", () => {
    expect(entries.find((entry) => entry.id === "code")?.opens).toBe("code/workspace/files");
  });
});
