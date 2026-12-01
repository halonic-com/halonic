import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { button, fakeStudio } from "../fake-studio.test-helper.ts";
import { placesList } from "../screen.ts";
import { keys } from "../webdriver.ts";
import { buttonLabels, screenText } from "../words.ts";
import { onWorkspace, openDemo } from "./open-demo.ts";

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

  // Run 46601514353: the restarted app showed Welcome while it reopened the demo, the reopen took
  // Welcome away before Open demo turned on, and the step waited for it until it gave up.
  it("is on the workspace when the start's reopen takes Welcome away before Open demo turns on", async () => {
    const studio = fakeStudio(`Welcome ${buttonLabels.openDemo.text} Starting the engine…`);
    let waits = 0;

    const outcome = await onWorkspace({
      ...studio.context,
      sleep: async () => {
        waits += 1;
        if (waits !== 2) return;
        studio.windows.set("main", { text: "Acme demo Home", buttons: new Map() });
        studio.elements.set(placesList, 1);
      },
    });

    expect(outcome).toEqual({ passed: true });
    expect(studio.clicks).not.toContain(buttonLabels.openDemo.text);
    expect(waits).toBeLessThan(5);
  });

  // The other side of the rail check: without the rail, Welcome is still up and the step waits on.
  it("keeps waiting on Welcome while Open demo stays off and no rail shows", async () => {
    const studio = fakeStudio(`Welcome ${buttonLabels.openDemo.text} Starting the engine…`);

    const outcome = await onWorkspace(studio.context);

    expect(outcome).toMatchObject({ passed: false, code: "ENGINE_NOT_STARTED" });
    expect(studio.clicks).not.toContain(buttonLabels.openDemo.text);
  });
});
