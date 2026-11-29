import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { screenText } from "../words.ts";
import { librarySectionParts, librarySections, librarySectionWords } from "./library-sections.ts";

const repo = new URL("../../../../../", import.meta.url);

const names = Object.values(librarySectionWords).map((word) => word.text);
const agents = librarySectionWords.agents.text;

/** A Studio whose Library shows the rows in `shown` below its list; clicking Agents marks it. */
function studioWithSections(shown: readonly string[] = names, marks = true): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", screenText.inbox.text);
  button(studio, "main", screenText.library.text, () => {
    for (const name of shown) studio.elements.set(librarySectionParts.sectionRow(name), 1);
  });
  button(studio, "main", agents, () => {
    if (marks) studio.elements.set(librarySectionParts.currentRow(agents), 1);
  });
  return studio;
}

verifies("studio-click-test.library-sections", () => {
  it("passes when the three rows show and Agents stays marked in the Library's list, then gives the size back", async () => {
    const studio = studioWithSections();
    await expect(librarySections.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([screenText.inbox.text, screenText.library.text, agents]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_LIBRARY_SECTION when a row is missing below the Library's list", async () => {
    const studio = studioWithSections([agents, librarySectionWords.workflows.text]);
    await expect(librarySections.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_LIBRARY_SECTION",
      note: expect.stringContaining(librarySectionWords.routines.text),
    });
    expect(studio.resizes).toHaveLength(2);
  });

  it("fails as AGENTS_NOT_OPENED when the Agents row shows but can't be clicked", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", screenText.library.text, () => {
      for (const name of names) studio.elements.set(librarySectionParts.sectionRow(name), 1);
    });
    await expect(librarySections.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "AGENTS_NOT_OPENED",
    });
  });

  it("fails as LIBRARY_LIST_LEFT when the list column stops showing the Library's list", async () => {
    await expect(
      librarySections.run(studioWithSections(names, false).context),
    ).resolves.toMatchObject({ passed: false, code: "LIBRARY_LIST_LEFT" });
  });

  it("fails as SECTION_IN_SIDEBAR when a sidebar beside the list still lists Routines", async () => {
    const studio = studioWithSections();
    studio.elements.set(librarySectionParts.sidebarRow(librarySectionWords.routines.text), 1);
    await expect(librarySections.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "SECTION_IN_SIDEBAR",
    });
  });

  it("reads the places' names from the shell's place names", async () => {
    for (const word of Object.values(librarySectionWords)) {
      const source = await readFile(new URL(word.file, repo), "utf8");
      expect(source).toContain(`label: "${word.text}"`);
    }
  });
});
