import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { drawFilterChip, fakeStudio } from "../fake-studio.test-helper.ts";
import {
  filterChipLook,
  firstFilterChip,
  firstProjectChip,
  hubChipsLabel,
  projectChipLook,
} from "./filter-chip-look.ts";

const repo = new URL("../../../../../", import.meta.url);

verifies("studio-click-test.inbox-project-chips", () => {
  it("passes a 32px full pill and fails another height as FILTER_CHIP_LOOK", async () => {
    const studio = fakeStudio("Inbox");
    drawFilterChip(studio, firstProjectChip);
    await expect(projectChipLook(studio.context, "The Inbox", 0)).resolves.toEqual({
      passed: true,
    });
    const tall = fakeStudio("Inbox");
    drawFilterChip(tall, firstProjectChip, { minHeight: "36px" });
    await expect(projectChipLook(tall.context, "The Inbox", 0)).resolves.toMatchObject({
      passed: false,
      code: "FILTER_CHIP_LOOK",
    });
  });

  it("names the Inbox's line as the project line does", async () => {
    const source = await readFile(
      new URL("packages/studio/features/inbox/src/ui/project-line.tsx", repo),
      "utf8",
    );
    expect(source).toContain('aria-label="Project"');
    expect(firstProjectChip.chip).toContain("@aria-label='Project'");
  });

  it("fails as NO_FILTER_CHIPS when the project line shows none", async () => {
    const studio = fakeStudio("Inbox");
    await expect(projectChipLook(studio.context, "The Inbox", 0)).resolves.toMatchObject({
      code: "NO_FILTER_CHIPS",
    });
  });
});

verifies("studio-click-test.chips-bell-look", () => {
  it("names the Agents list's Hub row as the agents feature does", async () => {
    const words = await readFile(new URL(hubChipsLabel.file, repo), "utf8");
    expect(words).toContain(`chipsLabel: "${hubChipsLabel.text}"`);
    expect(firstFilterChip.chip).toBe("(//*[@role='radiogroup' and @aria-label='Hub']/label)[1]");
  });

  it("fails a chip whose least height is 36px: the kit's chip is 32px", async () => {
    const studio = fakeStudio("Agents");
    drawFilterChip(studio, firstFilterChip, { minHeight: "36px" });
    await expect(filterChipLook(studio.context, "Acme's list", 0)).resolves.toMatchObject({
      passed: false,
      code: "FILTER_CHIP_LOOK",
    });
  });

  it.each(["3.40282e+38px", "16px"])(
    "passes a chip whose least height is 32px with %s corners",
    async (radius) => {
      const studio = fakeStudio("Agents");
      drawFilterChip(studio, firstFilterChip, { radius });
      await expect(filterChipLook(studio.context, "Acme's list", 0)).resolves.toEqual({
        passed: true,
      });
    },
  );

  it.each([
    [{ minHeight: "28px" }, "28px least height and 3.40282e+38px corners"],
    [{ radius: "8px" }, "32px least height and 8px corners"],
    [{ minHeight: "", radius: "" }, "no least height and no corners"],
  ] as const)("fails as FILTER_CHIP_LOOK when only %o breaks the look", async (values, read) => {
    const studio = fakeStudio("Agents");
    drawFilterChip(studio, firstFilterChip, values);
    await expect(filterChipLook(studio.context, "Acme's list", 0)).resolves.toEqual({
      passed: false,
      code: "FILTER_CHIP_LOOK",
      note: `Acme's list: its first chip has ${read}, not 32px and full corners.`,
    });
  });

  it("fails as NO_FILTER_CHIPS when no row of chips shows in time", async () => {
    const studio = fakeStudio("Agents");
    await expect(filterChipLook(studio.context, "Acme's list", 4_000)).resolves.toEqual({
      passed: false,
      code: "NO_FILTER_CHIPS",
      note: "Acme's list shows no filter chips.",
    });
  });
});
