import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import {
  entryWithoutName,
  railNames,
  railTablet,
  settingsName,
  tabletWindow,
} from "./rail-tablet.ts";

/** A Studio whose rail shows `names` names, `without` entries with none, and Settings' if asked. */
function studioThat(names = 5, without = 0, settings = true): FakeStudio {
  const studio = fakeStudio("Acme");
  studio.elements.set(railNames, names);
  studio.elements.set(entryWithoutName, without);
  studio.elements.set(settingsName, settings ? 1 : 0);
  return studio;
}

verifies("studio-click-test.rail-tablet-step", () => {
  it("runs right before the More page step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.indexOf("more-follows-rail")).toBe(ids.indexOf("rail-tablet") + 1);
  });

  it("passes in a 768 × 800 window when each entry and Settings show their names, then gives the size back", async () => {
    const studio = studioThat();
    await expect(railTablet.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.resizes).toEqual([tabletWindow, { width: 800, height: 600 }]);
  });

  it("fails as NO_RAIL_NAMES when the rail shows no names", async () => {
    await expect(railTablet.run(studioThat(0).context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RAIL_NAMES",
    });
  });

  it("fails as ENTRY_WITHOUT_NAME when an entry shows no name", async () => {
    await expect(railTablet.run(studioThat(4, 1).context)).resolves.toMatchObject({
      passed: false,
      code: "ENTRY_WITHOUT_NAME",
    });
  });

  it("fails as NO_SETTINGS_NAME when Settings shows no name", async () => {
    await expect(railTablet.run(studioThat(5, 0, false).context)).resolves.toMatchObject({
      passed: false,
      code: "NO_SETTINGS_NAME",
    });
  });
});
