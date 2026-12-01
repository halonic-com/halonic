import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { placePages } from "../place-words.ts";
import { closeSettingsLabel, screenText } from "../words.ts";
import { paneHeadingNamed, placesOpen } from "./places-open.ts";

/**
 * A workspace whose Places list opens each place, which then shows `pageText`
 * of it; its × closes the Settings dialog an earlier step left open.
 */
function studioWithPlaces(pageText: (name: string) => string): FakeStudio {
  const studio = fakeStudio("Settings");
  const main = () => studio.windows.get("main") ?? { text: "", buttons: new Map() };
  button(studio, "main", closeSettingsLabel, () => {
    main().text = "Acme";
  });
  // As in the app: the places are rows in the list the Places button opens, which a pick closes.
  button(studio, "main", screenText.places.text, () => {
    for (const { place } of placePages) {
      button(studio, "main", place.text, () => {
        main().text = pageText(place.text);
        for (const other of placePages) main().buttons.delete(other.place.text);
      });
    }
  });
  // A folder with history shows "Changes" as the content pane's h2 in a wide window.
  studio.elements.set(paneHeadingNamed("Changes"), 1);
  return studio;
}

const repo = new URL("../../../../../", import.meta.url);

/** Each place's first expected text, and its wide text, so its page shows as it should. */
function shownPage(name: string): string {
  const page = placePages.find((each) => each.place.text === name);
  return [page?.shows[0]?.text, page?.wide?.text].filter((text) => text !== undefined).join(" ");
}

verifies("studio-click-test.places-open", () => {
  describe("the places step, the places open", () => {
    it("closes Settings, then opens each place from the Places list and passes on its text", async () => {
      const studio = studioWithPlaces(shownPage);
      await expect(placesOpen.run(studio.context)).resolves.toEqual({ passed: true });
      const places = placePages.flatMap(({ place }) => [screenText.places.text, place.text]);
      expect(studio.clicks).toEqual([closeSettingsLabel, ...places]);
    });

    it("passes Changes on any state of a workspace's history", async () => {
      const changes = placePages.find((page) => page.place.text === "Changes");
      for (const state of changes?.shows ?? []) {
        const studio = studioWithPlaces((name) =>
          name === "Changes" ? state.text : shownPage(name),
        );
        await expect(placesOpen.run(studio.context)).resolves.toEqual({ passed: true });
      }
    });

    it("passes Runs on its summary line when a connected account lists runs", async () => {
      const studio = studioWithPlaces((name) =>
        name === "Runs" ? "Runs Today: 1 run · 0 failed Costs All runs" : shownPage(name),
      );
      await expect(placesOpen.run(studio.context)).resolves.toEqual({ passed: true });
    });

    it("checks every place after a failure, with the first failure's code", async () => {
      const studio = studioWithPlaces((name) => {
        if (name === "Inbox") return "Couldn't load the Inbox";
        if (name === "Changes") return "Changes";
        return shownPage(name);
      });
      const outcome = await placesOpen.run(studio.context);
      expect(outcome).toEqual({
        passed: false,
        code: "INBOX_LOAD_FAILED",
        note: "Inbox: Couldn't load the Inbox\nChanges: Changes",
      });
    });

    it("widens the window to see the Runs and Changes content panes, then gives the size back", async () => {
      const studio = studioWithPlaces(shownPage);
      await expect(placesOpen.run(studio.context)).resolves.toEqual({ passed: true });
      const wideAndBack = [
        { width: 1280, height: 800 },
        { width: 800, height: 600 },
      ];
      expect(studio.resizes).toEqual([...wideAndBack, ...wideAndBack]);
    });

    it("fails as NO_CHANGES_WIDE_PAGE when a wide window shows no Changes content pane", async () => {
      const studio = studioWithPlaces(shownPage);
      studio.elements.delete(paneHeadingNamed("Changes"));
      const outcome = await placesOpen.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_CHANGES_WIDE_PAGE" });
      expect(outcome.passed ? "" : outcome.note).toContain(
        'Changes, in a wide window: no "Changes" heading in a content pane.',
      );
      expect(studio.windowSize).toEqual({ width: 800, height: 600 });
    });

    it.each(["Keep a history of your work", "Halonic needs git to keep versions."])(
      "looks for no Changes content pane on a page that says %s",
      async (state) => {
        const studio = studioWithPlaces((name) => (name === "Changes" ? state : shownPage(name)));
        studio.elements.delete(paneHeadingNamed("Changes"));
        await expect(placesOpen.run(studio.context)).resolves.toEqual({ passed: true });
        // Only Runs widens the window.
        expect(studio.resizes).toHaveLength(2);
      },
    );

    it("looks for the h2 in the active tab's page, not the page's h1 or the list column's h2", () => {
      expect(paneHeadingNamed("Changes")).toBe(
        "//div[@data-tab-page and not(@hidden)]//h2[normalize-space()='Changes']",
      );
    });

    it("fails as NO_RUNS_WIDE_PAGE when a wide window shows no content pane beside the list", async () => {
      const runs = placePages.find((page) => page.place.text === "Runs");
      const studio = studioWithPlaces((name) =>
        name === "Runs" ? (runs?.shows[0]?.text ?? "") : shownPage(name),
      );
      const outcome = await placesOpen.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_RUNS_WIDE_PAGE" });
      expect(outcome.passed ? "" : outcome.note).toContain("Runs, in a wide window:");
      expect(studio.windowSize).toEqual({ width: 800, height: 600 });
    });

    const texts = placePages.flatMap((page) => [
      page.place,
      ...page.shows,
      ...(page.failed === undefined ? [] : [page.failed]),
      ...(page.wide === undefined ? [] : [page.wide]),
      ...(page.paneHeading === undefined ? [] : [page.paneHeading]),
    ]);
    it.each(texts)("reads $text from $file, which still holds it", async ({ text, file }) => {
      const source = await readFile(new URL(file, repo), "utf8");
      expect(source).toContain(text);
    });

    it("fails as NO_<PLACE>_PAGE when a place isn't in the list", async () => {
      const studio = fakeStudio("Acme");
      const outcome = await placesOpen.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "NO_INBOX_PAGE" });
      expect(outcome.passed ? "" : outcome.note).toContain("Library: not in the Places list.");
    });
  });
});
