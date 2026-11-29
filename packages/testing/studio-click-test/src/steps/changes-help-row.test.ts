import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels } from "../words.ts";
import { changesHelpParts, changesHelpRow } from "./changes-help-row.ts";
import { changesWords } from "./changes-plain-lists.ts";
import { pullRequestsParts } from "./changes-pull-requests.ts";

const repo = new URL("../../../../../", import.meta.url);

/** What the fake Changes list column shows below its list, and how its Help menu behaves. */
interface Script {
  /** Whether Help comes after the Pull requests row; yes by default. */
  readonly below?: boolean;
  /** Whether a click on Help opens its menu; yes by default. */
  readonly opens?: boolean;
  /** Whether Escape closes the menu; yes by default. */
  readonly escapeCloses?: boolean;
}

/** A Studio whose Changes shows its list in the list column, with Pull requests and Help below. */
function studioWithHelp(script: Script = {}): FakeStudio {
  const { below = true, opens = true, escapeCloses = true } = script;
  const studio = fakeStudio("Acme");
  button(studio, "main", changesWords.place.text, () => {
    studio.elements.set(changesHelpParts.column, 1);
    studio.elements.set(pullRequestsParts.sectionRow, 1);
    studio.elements.set(changesHelpParts.help, 1);
    if (below) studio.elements.set(changesHelpParts.belowSections, 1);
  });
  button(studio, "main", buttonLabels.help.text, () => {
    if (opens) studio.elements.set(changesHelpParts.open, 1);
  });
  button(studio, "main", keys.escape, () => {
    if (escapeCloses) studio.elements.delete(changesHelpParts.open);
  });
  return studio;
}

verifies("studio-click-test.changes-help-row", () => {
  it("passes when Help below Changes' list opens its menu and Escape closes it, then gives the size back", async () => {
    const studio = studioWithHelp();
    await expect(changesHelpRow.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([changesWords.place.text, buttonLabels.help.text, keys.escape]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("passes where Changes' list lists no Pull requests row and Help shows under the list", async () => {
    const studio = studioWithHelp({ below: false });
    button(studio, "main", changesWords.place.text, () => {
      studio.elements.set(changesHelpParts.column, 1);
      studio.elements.set(changesHelpParts.help, 1);
    });
    await expect(changesHelpRow.run(studio.context)).resolves.toEqual({ passed: true });
  });

  it("fails as NO_CHANGES when Changes doesn't open, and gives the size back", async () => {
    const studio = fakeStudio("Acme");
    await expect(changesHelpRow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGES",
    });
    expect(studio.resizes).toHaveLength(2);
  });

  it("fails as NO_CHANGES_LIST when the list column doesn't show Changes' list", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text);
    await expect(changesHelpRow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGES_LIST",
    });
  });

  it("fails as NO_HELP_ROW when no Help row shows below the list", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text, () =>
      studio.elements.set(changesHelpParts.column, 1),
    );
    await expect(changesHelpRow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_HELP_ROW",
    });
  });

  it("fails as HELP_ABOVE_SECTIONS when Help isn't after the Pull requests row", async () => {
    await expect(
      changesHelpRow.run(studioWithHelp({ below: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "HELP_ABOVE_SECTIONS" });
  });

  it("fails as HELP_NOT_CLICKED when the row shows but can't be clicked", async () => {
    const studio = studioWithHelp();
    studio.windows.get("main")?.buttons.delete(buttonLabels.help.text);
    await expect(changesHelpRow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "HELP_NOT_CLICKED",
    });
  });

  it("fails as NO_HELP_MENU when the click opens no menu", async () => {
    await expect(
      changesHelpRow.run(studioWithHelp({ opens: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_HELP_MENU" });
  });

  it("fails as HELP_MENU_STAYED_OPEN when Escape leaves the menu open", async () => {
    const studio = studioWithHelp({ escapeCloses: false });
    await expect(changesHelpRow.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "HELP_MENU_STAYED_OPEN",
    });
    expect(studio.clicks.at(-1)).toBe(keys.escape);
  });

  it("looks for Help only among the rows below Changes' list, and reads its name from the Places list", async () => {
    expect(changesHelpParts.help).toMatch(
      /^\/\/\*\[@data-place-list='changes'\]\/\/\*\[@data-place-sections\]/,
    );
    const source = await readFile(new URL(buttonLabels.help.file, repo), "utf8");
    expect(source).toContain(`>${buttonLabels.help.text}<`);
  });
});
