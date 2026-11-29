import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { changesWords } from "./changes-plain-lists.ts";
import {
  changesPullRequests,
  pullRequestsParts,
  pullRequestsWord,
} from "./changes-pull-requests.ts";

const repo = new URL("../../../../../", import.meta.url);

/** A Studio whose Changes shows a Pull requests row in its list, which the click marks. */
function studioWithSection(marks = true): FakeStudio {
  const studio = fakeStudio("Acme");
  button(studio, "main", changesWords.place.text, () =>
    studio.elements.set(pullRequestsParts.sectionRow, 1),
  );
  button(studio, "main", pullRequestsWord.text, () => {
    if (marks) studio.elements.set(pullRequestsParts.currentRow, 1);
  });
  return studio;
}

verifies("studio-click-test.changes-pull-requests", () => {
  it("passes when the Pull requests row stays marked in Changes' list, then gives the size back", async () => {
    const studio = studioWithSection();
    await expect(changesPullRequests.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([changesWords.place.text, pullRequestsWord.text]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("fails as NO_CHANGES when Changes doesn't open, and gives the size back", async () => {
    const studio = fakeStudio("Acme");
    await expect(changesPullRequests.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHANGES",
    });
    expect(studio.resizes).toHaveLength(2);
  });

  it("fails as PULL_REQUESTS_NOT_OPENED when the row shows but can't be clicked", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text, () =>
      studio.elements.set(pullRequestsParts.sectionRow, 1),
    );
    await expect(changesPullRequests.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "PULL_REQUESTS_NOT_OPENED",
    });
  });

  it("fails as NO_PULL_REQUESTS_SECTION when Changes' list has no Pull requests row", async () => {
    const studio = fakeStudio("Acme");
    button(studio, "main", changesWords.place.text);
    await expect(changesPullRequests.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_PULL_REQUESTS_SECTION",
    });
  });

  it("fails as CHANGES_LIST_LEFT when the list column stops showing Changes' list", async () => {
    await expect(changesPullRequests.run(studioWithSection(false).context)).resolves.toMatchObject({
      passed: false,
      code: "CHANGES_LIST_LEFT",
    });
  });

  it("fails as PULL_REQUESTS_IN_SIDEBAR when a sidebar beside the list still lists it", async () => {
    const studio = studioWithSection();
    studio.elements.set(pullRequestsParts.sidebarRow, 1);
    await expect(changesPullRequests.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "PULL_REQUESTS_IN_SIDEBAR",
    });
  });

  it("reads the place's name from the shell's place names", async () => {
    const source = await readFile(new URL(pullRequestsWord.file, repo), "utf8");
    expect(source).toContain(`label: "${pullRequestsWord.text}"`);
  });
});
