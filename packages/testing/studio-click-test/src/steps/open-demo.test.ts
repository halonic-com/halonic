import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels, screenText } from "../words.ts";
import { openDemo } from "./open-demo.ts";

const modalTitle = screenText.sandboxOnboarding.text;

verifies("studio-click-test.steps", () => {
  // Run 46366895418: the page wrote its mark as it opened the modal, so the step took the mark
  // for an earlier start's, left the modal up and the engine step couldn't click Places (HAL-21233).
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

  it("presses no Escape when the page's mark is there and no modal is on screen", async () => {
    // A fresh module: the step looks for the modal once per app start, and the test above or a
    // shuffled order may have looked already.
    vi.resetModules();
    const fresh = await import("./open-demo.ts");
    const studio = fakeStudio(buttonLabels.openDemo.text);
    button(studio, "main", buttonLabels.openDemo.text, () => {
      studio.windows.set("main", { text: "Acme demo", buttons: new Map() });
    });
    studio.scriptAnswers.push(true);
    // With the mark there, the step reads the screen once and doesn't wait for the modal.
    let reads = 0;
    const pageText = studio.context.driver.pageText.bind(studio.context.driver);

    const outcome = await fresh.openDemo({
      ...studio.context,
      driver: {
        ...studio.context.driver,
        pageText: () => {
          reads += 1;
          return pageText();
        },
      },
    });

    expect(outcome).toEqual({ passed: true });
    expect(studio.clicks).not.toContain(keys.escape);
    expect(reads).toBe(1);
  });
});
