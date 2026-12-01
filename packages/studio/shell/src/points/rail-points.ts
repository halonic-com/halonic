import { ShellError } from "../shell-error.ts";
import { isSidebarPlace } from "./frame.ts";
import {
  byOrder,
  type Point,
  type PointGuard,
  PointStore,
  type Registered,
} from "./point-store.ts";
import {
  type FolderFacts,
  homeRailEntry,
  type RailEntry,
  type RailEntryContribution,
  type RailEntryPage,
  railEntryIds,
  type ShownRailEntryId,
  settingsRailEntry,
} from "./rail.ts";

/** The id the shell's own rail entries carry as their `featureId`. */
const shellId = "shell";

/**
 * A rail entry's page as the window reads it (`shell.rail-entry-page`): its view and list column,
 * the key it is drawn at (`id`, the entry's `opens`), the name its tab carries and the feature
 * that added the entry.
 */
export interface RailPage extends RailEntryPage {
  readonly id: string;
  /** The entry's label, which names the page's tab however it is opened, such as "Messenger". */
  readonly title: string;
  readonly featureId: string;
}

/** What the shell's frame reads from the rail (`shell.rail-entries`). */
export interface RailContributions {
  /**
   * The entries to show for a folder with these facts: Home, then each feature's entry whose
   * rule holds, by `order`, then Settings last. `kept` stays in even when its rule no longer
   * holds, so the entry of the page the person is on never disappears under them: the active
   * tab's on the desktop, the phone's page in the phone layout.
   */
  shown(facts: FolderFacts, kept?: ShownRailEntryId): readonly Registered<RailEntry>[];
  /**
   * The entry `id`, whatever the open folder's facts, or `undefined` when no feature added it: an
   * entry's own window shows it even while its rule doesn't hold (`shell.rail-entry-window`).
   */
  entry(id: ShownRailEntryId): Registered<RailEntry> | undefined;
  /**
   * The page an entry brings for the tab key `key` (`shell.rail-entry-page`), or `undefined`
   * when no entry draws that key: a sidebar place, an item, or a key nobody opens. It is there
   * whether or not the entry shows for the open folder, so an open tab keeps its page.
   */
  page(key: string): RailPage | undefined;
  /** Every page an entry brings, so the window's routes can name each one. */
  pages(): readonly RailPage[];
}

/** Holds the rail entries features add, then serves the ones a folder shows. */
export class RailStore {
  private readonly entries = new PointStore<RailEntryContribution>("rail.add", ["id"]);

  /** The `rail` point for one feature. */
  pointFor(featureId: string, guard: PointGuard): Point<RailEntryContribution> {
    return {
      add: (entry) => {
        guard("rail.add");
        rejectUnknownEntry(entry, featureId);
        this.rejectTakenEntry(entry, featureId);
        checkEntryLabel(entry, featureId);
        this.rejectHeldKeys(entry, featureId);
        this.rejectPage(entry, featureId);
        this.entries.add(featureId, entry);
      },
    };
  }

  /**
   * Checks, once every feature has registered, that no entry holds an item kind whose place
   * another entry holds: the tab would then belong to both (`shell.rail`).
   *
   * @throws ShellError naming both entries
   */
  check(placeOfKind: (kind: string) => string | undefined): void {
    const all: readonly RailEntry[] = [homeRailEntry, ...this.entries.all()];
    for (const entry of all) {
      for (const key of entry.holds) {
        const place = placeOfKind(key);
        if (place === undefined) continue;
        const holder = all.find((other) => other !== entry && other.holds.includes(place));
        if (holder !== undefined) {
          throw new ShellError(
            `The rail's entries: the entry "${entry.id}" holds the kind "${key}", whose place "${place}" the entry "${holder.id}" holds. Hold the place in one entry only.`,
          );
        }
      }
    }
  }

  /** The read side, for the shell's frame. */
  contributions(): RailContributions {
    const home = Object.freeze({ ...homeRailEntry, featureId: shellId });
    const settings = Object.freeze({ ...settingsRailEntry, featureId: shellId });
    // Made once, so the window gets the same page for the same key on every render.
    const pages = new Map<string, RailPage>();
    for (const { page, opens, label, featureId } of this.entries.all()) {
      if (page !== undefined && opens !== undefined) {
        pages.set(opens, Object.freeze({ ...page, id: opens, title: label, featureId }));
      }
    }
    return {
      shown: (facts, kept) => {
        const features = this.entries
          .all()
          .filter((entry) => entry.id === kept || entry.shows(facts));
        return [home, ...byOrder(features), settings];
      },
      entry: (id) => {
        if (id === home.id) return home;
        if (id === settings.id) return settings;
        return this.entries.get(id);
      },
      page: (key) => pages.get(key),
      pages: () => [...pages.values()],
    };
  }

  /** An entry is one sub-app, so the generic "rename one" message wouldn't help. */
  private rejectTakenEntry(entry: RailEntryContribution, featureId: string): void {
    const existing = this.entries.get(entry.id);
    if (existing !== undefined) {
      throw new ShellError(
        `rail.add: the entry "${entry.id}" is added by both "${existing.featureId}" and "${featureId}". Each rail entry belongs to one feature.`,
      );
    }
  }

  /**
   * A page is drawn at the entry's `opens`, so it needs one; a sidebar place draws its own page
   * and sub-pages there; and two pages at one key would make the window's page a guess.
   */
  private rejectPage(entry: RailEntryContribution, featureId: string): void {
    if (entry.page === undefined) return;
    const { opens } = entry;
    if (opens === undefined) {
      throw new ShellError(
        `rail.add: the feature "${featureId}" gives the entry "${entry.id}" a page but no \`opens\`. Set \`opens\` to the key the page is drawn at, such as "${entry.id}".`,
      );
    }
    // A place draws its sub-pages too (`inbox/drafts`), so the page would never show there either.
    const place = opens.split("/")[0] ?? opens;
    if (isSidebarPlace(place)) {
      const where = place === opens ? "a sidebar place" : `under the sidebar place "${place}"`;
      throw new ShellError(
        `rail.add: the feature "${featureId}" gives the entry "${entry.id}" a page at "${opens}", ${where}. The place draws its own page (places.add); leave \`page\` out, or open a key of the entry's own.`,
      );
    }
    const taken = this.entries
      .all()
      .find((other) => other.page !== undefined && other.opens === opens);
    if (taken !== undefined) {
      throw new ShellError(
        `rail.add: the entries "${taken.id}" (feature "${taken.featureId}") and "${entry.id}" (feature "${featureId}") both bring a page at "${opens}". One key has one page.`,
      );
    }
  }

  /**
   * A tab can be in one entry only, so two entries holding a key would make the selection a
   * guess.
   */
  private rejectHeldKeys(entry: RailEntryContribution, featureId: string): void {
    const others = [homeRailEntry, ...this.entries.all()];
    for (const key of entry.holds) {
      const holder = others.find((other) => other.holds.includes(key));
      if (holder !== undefined) {
        const by = "featureId" in holder ? `"${holder.featureId}"` : "the shell";
        throw new ShellError(
          `rail.add: the feature "${featureId}" holds "${key}" in the entry "${entry.id}", which ${by} already holds in "${holder.id}". A tab is in one entry only.`,
        );
      }
    }
  }
}

/**
 * The rail's entries are fixed by design, so a feature can't make one up or add Home or
 * Settings.
 */
function rejectUnknownEntry(entry: RailEntryContribution, featureId: string): void {
  const id: string = entry.id;
  if (id === homeRailEntry.id || id === settingsRailEntry.id) {
    throw new ShellError(
      `rail.add: the feature "${featureId}" adds the entry "${id}", which the shell adds itself.`,
    );
  }
  if (!(railEntryIds as readonly string[]).includes(id)) {
    throw new ShellError(
      `rail.add: the feature "${featureId}" adds the entry ${JSON.stringify(id)}, which isn't one of the rail's entries (${railEntryIds.join(", ")}). Add a page to an entry's list instead, or ask for a new entry in the design.`,
    );
  }
}

/** The tooltip and screen readers name the entry by its label, so it can't be empty. */
function checkEntryLabel(entry: RailEntryContribution, featureId: string): void {
  if (typeof entry.label !== "string" || entry.label.trim() === "") {
    throw new ShellError(
      `rail.add: the feature "${featureId}" gives the entry "${entry.id}" no label. Give it the name its tooltip shows, such as "Inbox".`,
    );
  }
}
