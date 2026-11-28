import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { drawStyles, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { bellStroke, noticeBellLook, noticeRowParts } from "./notice-bell-look.ts";

const repo = new URL("../../../../../", import.meta.url);

/** Acme's notice row. */
const parts = noticeRowParts("Daily summary failed");

/** Draws the notice's row with a tile of the computed values given, the kit's by default. */
function drawNotice(studio: FakeStudio, values: Readonly<Record<string, string>> = {}): void {
  studio.elements.set(parts.row, 1);
  studio.elements.set(parts.bell, 1);
  drawStyles(studio, parts.tile, {
    height: "48px",
    "border-top-left-radius": "3.40282e+38px",
    "background-color": "rgb(241, 243, 245)",
    ...values,
  });
}

verifies("studio-click-test.chips-bell-look", () => {
  it("still draws the kit's bell with the stroke the step looks for", async () => {
    const icons = new URL("packages/studio/kit/src/icons/kind-icon.tsx", repo);
    expect(await readFile(icons, "utf8")).toContain(`d="${bellStroke}"`);
  });

  it("passes a 48px round, filled tile with the bell and no badge", async () => {
    const studio = fakeStudio("Notices");
    drawNotice(studio);
    await expect(noticeBellLook(studio.context, "Acme's notice", parts)).resolves.toEqual({
      passed: true,
    });
  });

  it.each([
    [{ height: "40px" }, "its tile is 40px high with 3.40282e+38px corners, not 48px and round"],
    [
      { "border-top-left-radius": "8px" },
      "its tile is 48px high with 8px corners, not 48px and round",
    ],
    [{ "background-color": "rgba(0, 0, 0, 0)" }, "its tile has no fill"],
  ])("fails as NOTICE_TILE when only %o breaks the tile", async (values, fault) => {
    const studio = fakeStudio("Notices");
    drawNotice(studio, values);
    await expect(noticeBellLook(studio.context, "Acme's notice", parts)).resolves.toEqual({
      passed: false,
      code: "NOTICE_TILE",
      note: `Acme's notice: ${fault}.`,
    });
  });

  it("fails as NO_NOTICE_BELL when the tile shows another mark", async () => {
    const studio = fakeStudio("Notices");
    drawNotice(studio);
    studio.elements.delete(parts.bell);
    await expect(noticeBellLook(studio.context, "Acme's notice", parts)).resolves.toEqual({
      passed: false,
      code: "NO_NOTICE_BELL",
      note: "Acme's notice: its tile shows no bell.",
    });
  });

  // A badged Avatar wraps its tile in a holder with no corners or fill, which comes first in the row.
  it("fails as NOTICE_BADGE when the mark has a badge, around a holder with no corners", async () => {
    const studio = fakeStudio("Notices");
    drawNotice(studio, { "border-top-left-radius": "0px", "background-color": "rgba(0, 0, 0, 0)" });
    studio.elements.set(parts.badge, 1);
    await expect(noticeBellLook(studio.context, "Acme's notice", parts)).resolves.toMatchObject({
      passed: false,
      code: "NOTICE_BADGE",
    });
  });

  it("fails as NO_NOTICE when no row holds the title", async () => {
    await expect(
      noticeBellLook(fakeStudio("Notices").context, "Acme's notice", parts),
    ).resolves.toMatchObject({ passed: false, code: "NO_NOTICE" });
  });

  it("finds the innermost list item that holds the title, and its first child as the tile", () => {
    expect(parts.row).toBe(
      `(//li[contains(normalize-space(), 'Daily summary failed') and not(.//li)])[1]`,
    );
    expect(parts.tile).toBe(`${parts.row}/*[1]`);
    expect(parts.badge).toBe(`${parts.row}//*[@data-avatar-badge]`);
  });
});
