import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels, screenText } from "../words.ts";
import { openDemo } from "./open-demo.ts";

const modalTitle = screenText.sandboxOnboarding.text;

verifies("studio-click-test.steps", () => {
  // Run 46366895418: the page wrote its mark as it opened the modal, so the step took the mark
  // for an earlier start's, left the modal up and step 1 couldn't click Places (HAL-21233).
  it("closes the sandbox modal that is on screen even when the page's mark is already there", async () => {
    const studio = fakeStudio(buttonLabels.openDemo.text);
    button(studio, "main", buttonLabels.openDemo.text, () => {
      studio.windows.set("main", { text: `Acme demo ${modalTitle}`, buttons: new Map() });
      button(studio, "main", keys.escape, () => {
        const main = studio.windows.get("main");
        if (main !== undefined) main.text = "Acme demo";
      });
    });
    studio.scriptAnswers.push(true);

    const outcome = await openDemo(studio.context);

    expect(outcome).toEqual({ passed: true });
    expect(studio.clicks).toContain(keys.escape);
    expect(studio.windows.get("main")?.text).not.toContain(modalTitle);
  });
});
