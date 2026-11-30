import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { moreFollowsRail, moreRow, phoneWindow, railEntryNamed } from "./more-follows-rail.ts";

const moreList = "//*[@role='grid' and @aria-label='More']";
const moreRows = `${moreList}//tr`;
const sizes = [{ width: 1280, height: 800 }, phoneWindow, { width: 800, height: 600 }];

/** The demo whose rail shows `onRail` and whose More page lists `rows` once its tab is tapped. */
function studioWith(onRail: readonly string[], rows: readonly string[]): FakeStudio {
  const studio = fakeStudio("Acme");
  for (const name of onRail) studio.elements.set(railEntryNamed(name), 1);
  button(studio, "main", "More", () => {
    studio.elements.set(moreList, 1);
    studio.elements.set(moreRows, rows.length);
    for (const [index, name] of rows.entries()) studio.elements.set(moreRow(index + 1, name), 1);
  });
  return studio;
}

verifies("studio-click-test.more-page-step", () => {
  it("passes when More lists the rail's other entries in its order, then Settings", async () => {
    const studio = studioWith(
      ["Code", "Library", "Changes"],
      ["Code", "Library", "Changes", "Settings"],
    );
    await expect(moreFollowsRail.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toContain("More");
    expect(studio.resizes).toEqual(sizes);
  });

  it("follows a rail without Code", async () => {
    const studio = studioWith(["Library", "Changes"], ["Library", "Changes", "Settings"]);
    await expect(moreFollowsRail.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails when More still lists places the rail's entries hold", async () => {
    const studio = studioWith(
      ["Library", "Changes"],
      ["Agents", "Workflows", "Library", "Changes", "Settings"],
    );
    const outcome = await moreFollowsRail.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "MORE_NOT_AS_RAIL" });
    expect(outcome).toMatchObject({
      note: expect.stringContaining("5 rows, where the rail gives 3: Library, Changes, Settings"),
    });
    expect(studio.resizes).toEqual(sizes);
  });

  it("fails when a row is out of the rail's order, naming the row", async () => {
    const studio = studioWith(
      ["Code", "Library", "Changes"],
      ["Library", "Code", "Changes", "Settings"],
    );
    const outcome = await moreFollowsRail.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "MORE_NOT_AS_RAIL" });
    expect(outcome).toMatchObject({ note: expect.stringContaining(`row 1 isn't "Code"`) });
  });

  it("fails when the rail shows none of the entries More would list", async () => {
    const studio = studioWith([], ["Settings"]);
    await expect(moreFollowsRail.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RAIL_ENTRIES",
    });
  });

  it("fails when the window can't be made as narrow as a phone", async () => {
    const studio = studioWith(["Library"], ["Library", "Settings"]);
    const setWindowSize = studio.context.driver.setWindowSize;
    // The window takes no width under 600px, as one with a larger least size.
    studio.context.driver.setWindowSize = (size) =>
      setWindowSize({ ...size, width: Math.max(size.width, 640) });
    await expect(moreFollowsRail.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_PHONE_WINDOW",
    });
  });

  it("fails when the narrow window shows no More tab, or the tab no More list", async () => {
    const noTab = fakeStudio("Acme");
    noTab.elements.set(railEntryNamed("Library"), 1);
    await expect(moreFollowsRail.run(noTab.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_MORE_TAB",
    });

    const noList = fakeStudio("Acme");
    noList.elements.set(railEntryNamed("Library"), 1);
    button(noList, "main", "More");
    await expect(moreFollowsRail.run(noList.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_MORE_PAGE",
    });
  });
});
