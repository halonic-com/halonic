import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { placesNav, railCurrent, railNav } from "./rail-current.ts";

/** A wide window with the given number of rail and sidebar `nav`s. */
function studioWithNavs(rails: number, sidebars: number): FakeStudio {
  const studio = fakeStudio("Acme");
  studio.elements.set(railNav, rails);
  studio.elements.set(placesNav, sidebars);
  return studio;
}

verifies("studio-click-test.rail-current-step", () => {
  describe("the rail step", () => {
    it("passes with one Apps and one Places nav, and gives the window its size back", async () => {
      const studio = studioWithNavs(1, 1);
      await expect(railCurrent.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.clicks).toEqual([]);
      expect(studio.resizes).toEqual([
        { width: 1280, height: 800 },
        { width: 800, height: 600 },
      ]);
    });

    it("fails as RAIL_LANDMARKS, saying what it saw, when two navs are named Places", async () => {
      const studio = studioWithNavs(0, 2);
      const outcome = await railCurrent.run(studio.context);
      expect(outcome).toMatchObject({ passed: false, code: "RAIL_LANDMARKS" });
      expect(outcome.passed ? "" : outcome.note).toContain(
        'Found 0 navigation named "Apps" and 2 named "Places"',
      );
    });
  });
});
