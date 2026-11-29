import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { defineFeature } from "../feature.ts";
import { createShell } from "../shell.ts";
import { ShellError } from "../shell-error.ts";
import type { Studio } from "../studio.ts";
import type { RailEntryContribution, RailEntryId, RailEntryPage } from "./rail.ts";

const page: RailEntryPage = { view: "ChatPage", load: async () => ({ ChatPage: () => null }) };

function entry(
  id: RailEntryId,
  opens: string | undefined,
  entryPage: RailEntryPage | undefined,
  shows = true,
): RailEntryContribution {
  const base = { id, label: id, icon: id, order: 10, holds: [id], opens, shows: () => shows };
  return entryPage === undefined ? base : { ...base, page: entryPage };
}

function feature(id: string, register: (studio: Studio) => void) {
  return defineFeature({ id, title: id, register });
}

function railOf(...features: ReturnType<typeof feature>[]) {
  return createShell({ features }).contributions.rail;
}

verifies("shell.rail-entry-page", () => {
  describe("the page an entry brings", () => {
    it("is read by the key the entry opens, with the feature that added it", () => {
      const listColumn = { view: "ChatList", load: async () => ({ ChatList: () => null }) };
      const rail = railOf(
        feature("chat", (studio) =>
          studio.rail.add(entry("messenger", "messenger", { ...page, listColumn })),
        ),
      );
      const read = rail.page("messenger");
      expect(read?.id).toBe("messenger");
      expect(read?.featureId).toBe("chat");
      expect(read?.view).toBe("ChatPage");
      expect(read?.listColumn).toBe(listColumn);
    });

    it("is the same object each time, so the window loads its view once", () => {
      const rail = railOf(
        feature("chat", (studio) => studio.rail.add(entry("messenger", "messenger", page))),
      );
      expect(rail.page("messenger")).toBe(rail.page("messenger"));
    });

    it("is none for a key no entry brings a page for", () => {
      const rail = railOf(
        feature("chat", (studio) => studio.rail.add(entry("messenger", "messenger", page))),
        feature("inbox", (studio) => studio.rail.add(entry("inbox", "inbox", undefined))),
      );
      expect(rail.page("inbox")).toBeUndefined();
      expect(rail.page("messenger/one")).toBeUndefined();
      expect(rail.page("agent/acme/sorter")).toBeUndefined();
    });

    it("stays while the entry's rule doesn't hold, so an open tab keeps its page", () => {
      const rail = railOf(
        feature("chat", (studio) => studio.rail.add(entry("messenger", "messenger", page, false))),
      );
      expect(rail.page("messenger")?.view).toBe("ChatPage");
    });
  });

  describe("what rail.add refuses", () => {
    it("a page with no key to open", () => {
      const add = () =>
        railOf(feature("chat", (studio) => studio.rail.add(entry("messenger", undefined, page))));
      expect(add).toThrow(ShellError);
      expect(add).toThrow(/the feature "chat" gives the entry "messenger" a page but no `opens`/);
    });

    it("a page at a sidebar place, which draws its own page", () => {
      const add = () =>
        railOf(feature("mail", (studio) => studio.rail.add(entry("inbox", "inbox", page))));
      expect(add).toThrow(ShellError);
      expect(add).toThrow(
        /the feature "mail" gives the entry "inbox" a page at "inbox", a sidebar place/,
      );
    });

    it("a page under a sidebar place, whose sub-pages the place draws", () => {
      const add = () =>
        railOf(feature("mail", (studio) => studio.rail.add(entry("inbox", "inbox/drafts", page))));
      expect(add).toThrow(ShellError);
      expect(add).toThrow(
        /gives the entry "inbox" a page at "inbox\/drafts", under the sidebar place "inbox"/,
      );
    });

    it("two entries with a page at the same key", () => {
      const add = () =>
        railOf(
          feature("chat", (studio) => studio.rail.add(entry("messenger", "chat", page))),
          feature("files", (studio) => studio.rail.add(entry("code", "chat", page))),
        );
      expect(add).toThrow(ShellError);
      expect(add).toThrow(
        /"messenger" \(feature "chat"\) and "code" \(feature "files"\) both bring a page at "chat"/,
      );
    });

    it("nothing when a second entry opens the same key without a page", () => {
      const rail = railOf(
        feature("chat", (studio) => studio.rail.add(entry("messenger", "chat", page))),
        feature("files", (studio) => studio.rail.add(entry("code", "chat", undefined))),
      );
      expect(rail.page("chat")?.featureId).toBe("chat");
    });
  });
});
