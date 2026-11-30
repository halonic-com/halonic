import { expect, type Page, test } from "@playwright/test";

/**
 * The Screen Recording explainer in its window (HAL-22349). The shell opens it at 600 × 380
 * (`show_permission` in apps/studio/src-tauri/src/feedback_permission.rs). At 480 × 380 the kit's
 * phone sizes applied, and once "Open System Settings" showed, the buttons ran past the right edge
 * and under the bottom of the window, which doesn't scroll.
 */
const explainerWindow = { width: 600, height: 380 };

/** Whether every button lies inside the viewport and the explainer has nothing to scroll. */
async function fitsTheWindow(page: Page, size: { width: number; height: number }) {
  const buttons = page.getByRole("button");
  await expect(buttons).toHaveCount(3);
  for (const button of await buttons.all()) {
    const box = await button.boundingBox();
    if (box === null) throw new Error("the button isn't laid out");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  const scroll = await page.locator("#root > div").evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }));
  expect(scroll.scrollWidth).toBe(scroll.clientWidth);
  expect(scroll.scrollHeight).toBe(scroll.clientHeight);
}

const states = [
  { name: "before Continue", query: "" },
  { name: "after Continue", query: "?asked=1" },
  {
    name: "after Continue, with a four-key shortcut",
    query: "?asked=1&shortcut=Ctrl%2BAlt%2BShift%2BF",
  },
];

for (const state of states) {
  test(`at 600 × 380, ${state.name}, every button shows and nothing scrolls`, async ({ page }) => {
    await page.setViewportSize(explainerWindow);
    await page.goto(`/permission.html${state.query}`);
    await expect(
      page.getByRole("heading", { name: "Allow screen capture for feedback" }),
    ).toBeVisible();
    await fitsTheWindow(page, explainerWindow);
  });
}

// The old window, kept so the check above is known to catch the cut-off buttons.
test.fail("at 480 × 380, after Continue, the buttons don't fit", async ({ page }) => {
  const oldWindow = { width: 480, height: 380 };
  await page.setViewportSize(oldWindow);
  await page.goto("/permission.html?asked=1");
  await expect(page.getByRole("button", { name: "Open System Settings" })).toBeVisible();
  await fitsTheWindow(page, oldWindow);
});
