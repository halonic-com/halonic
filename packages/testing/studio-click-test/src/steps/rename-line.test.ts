import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import { renameLine, typedAfterName, writerNameField, writerRenameLine } from "./rename-line.ts";
import { writerBox } from "./try-it.ts";

/**
 * Writer's page after the Try it steps: typing into its name field shows `line` under it, and Esc
 * takes the line away again unless `stays`.
 */
function studioOnWriter(line = writerRenameLine, stays = false): FakeStudio {
  const studio = fakeStudio("Acme Writer");
  const main = studio.windows.get("main");
  button(studio, "main", writerBox);
  button(studio, "main", writerNameField);
  studio.onType.set(writerNameField, () => {
    if (main !== undefined) main.text = `Acme Writer ${line}`;
  });
  button(studio, "main", keys.escape, () => {
    if (main !== undefined && !stays) main.text = "Acme Writer";
  });
  return studio;
}

verifies("studio-click-test.rename-line-step", () => {
  it("comes straight after the harness model step", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids[ids.indexOf("harness-model") + 1]).toBe("rename-line");
  });

  it("sees the line for Support reply's two steps, then puts Writer's name back with Esc", async () => {
    const studio = studioOnWriter();

    await expect(renameLine.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.typed).toEqual([typedAfterName]);
    expect(studio.clicks).toEqual([writerBox, writerNameField, keys.escape]);
    expect(writerRenameLine).toBe(
      "Also updates 2 places: Support reply (Read the email), Support reply (Draft a reply)",
    );
  });

  it("fails as NO_LINE without the line, and still presses Esc", async () => {
    const studio = studioOnWriter("Writer draft");

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({ code: "NO_LINE" });
    expect(studio.clicks).toContain(keys.escape);
  });

  it("fails as LINE_STAYS when Esc leaves the line", async () => {
    const studio = studioOnWriter(writerRenameLine, true);

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({ code: "LINE_STAYS" });
  });

  it("fails as NO_NAME_FIELD when Writer's page has no name field", async () => {
    const studio = studioOnWriter();
    studio.windows.get("main")?.buttons.delete(writerNameField);

    await expect(renameLine.run(studio.context)).resolves.toMatchObject({
      code: "NO_NAME_FIELD",
    });
  });
});
