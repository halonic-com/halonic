import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import {
  fieldWithLine,
  lineUnderField,
  renameLine,
  typedAfterName,
  writerNameField,
  writerRenameLine,
} from "./rename-line.ts";
import { writerBox } from "./try-it.ts";

/**
 * Writer's page after the Try it steps: typing into its name field shows `line` (none for null)
 * under it, tied to the field, and Esc takes the line away again unless `stays`. The page text
 * keeps the line after Esc either way, as the frame's live region does.
 */
function studioOnWriter(line: string | null = writerRenameLine, stays = false): FakeStudio {
  const studio = fakeStudio("Acme Writer");
  const main = studio.windows.get("main");
  const describe = (shown: boolean) => {
    studio.elements.set(fieldWithLine, shown ? 1 : 0);
    studio.elements.set(lineUnderField, shown && line === writerRenameLine ? 1 : 0);
  };
  button(studio, "main", writerBox);
  button(studio, "main", writerNameField);
  button(studio, "main", keys.end);
  studio.onType.set(writerNameField, () => {
    if (line === null) return;
    describe(true);
    if (main !== undefined) main.text = `Acme Writer ${line}`;
  });
  button(studio, "main", keys.escape, () => {
    if (!stays) describe(false);
  });
  return studio;
}

verifies("studio-click-test.rename-line-step", () => {
  it("comes straight after the harness model step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids[ids.indexOf("harness-model") + 1]).toBe("rename-line");
  });

  it("sees the line under the field, and Esc takes it off though the page text keeps it", async () => {
    const studio = studioOnWriter();

    await expect(renameLine.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.typed).toEqual([typedAfterName]);
    expect(studio.clicks).toEqual([writerBox, writerNameField, keys.end, keys.escape]);
    expect(studio.windows.get("main")?.text).toContain(writerRenameLine);
    expect(writerRenameLine).toBe(
      "Also updates 2 places: Support reply (Read the email), Support reply (Draft a reply)",
    );
  });

  it("fails as NO_LINE without the line, and still presses Esc", async () => {
    const studio = studioOnWriter(null);

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({ code: "NO_LINE" });
    expect(studio.clicks).toContain(keys.escape);
  });

  it("fails as LINE_STAYS when Esc leaves the line", async () => {
    const studio = studioOnWriter(writerRenameLine, true);

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({ code: "LINE_STAYS" });
  });

  it("fails as NO_LINE when the field's description isn't the line", async () => {
    const studio = studioOnWriter("Also updates 1 place: Support reply (Read the email)");

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({ code: "NO_LINE" });
  });

  it("finds the line as the element the field's aria-describedby names", () => {
    expect(fieldWithLine).toBe("//input[@aria-label='Agent name'][@aria-describedby]");
    expect(lineUnderField).toBe(
      `//*[@id=//input[@aria-label='Agent name']/@aria-describedby][normalize-space()='${writerRenameLine}']`,
    );
  });

  it("fails as NO_WRITER when Writer's page can't be opened", async () => {
    await expect(renameLine.run(fakeStudio("Acme").context)).resolves.toMatchObject({
      code: "NO_WRITER",
    });
  });

  it("fails as NO_NAME_FIELD when Writer's page has no name field", async () => {
    const studio = studioOnWriter();
    studio.windows.get("main")?.buttons.delete(writerNameField);

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({
      code: "NO_NAME_FIELD",
    });
  });
});
