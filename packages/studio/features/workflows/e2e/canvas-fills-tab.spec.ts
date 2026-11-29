import { expect, test } from "@playwright/test";

/**
 * The workflow canvas fills the tab under the header in the real window when the page has no
 * chat (HAL-21611). Without a definite height above it, the canvas stayed at its `min-h-80`
 * (320 px) and the rest of the tab was empty; jsdom has no layout, so only a browser sees it.
 */
test("the canvas fills the tab without the chat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/site-workflow.html");
  const canvas = page.getByRole("group", { name: "Workflow canvas" });
  await expect(canvas.locator("[data-step]")).toHaveCount(5);
  const panel = canvas.locator("xpath=ancestor::*[@role='tabpanel'][1]");

  const room = await panel.boundingBox();
  const box = await canvas.boundingBox();
  if (room === null || box === null) throw new Error("The canvas or its panel has no box.");
  // The view's own guide may sit above the canvas, so the canvas reaches the panel's bottom.
  const gap = room.y + room.height - (box.y + box.height);
  expect(Math.abs(gap), "the canvas reaches the panel's bottom").toBeLessThanOrEqual(2);
  expect(box.height, "the canvas is taller than its 320 px minimum").toBeGreaterThan(400);
});
