import { expect, test } from "@playwright/test";

/**
 * Home's own window in a short window: Home's sections scroll inside the framed panel, as in a tab
 * of Studio's window, and the window itself, frame and all, never scrolls (HAL-22735, look check
 * HAL-22730). jsdom has no layout, so a real Chromium and WebKit check it. Playwright has no
 * `verifies()`; `rail-entry-window.test.tsx` names the requirement.
 */
const shortWindows = [
  { width: 900, height: 700 },
  { width: 640, height: 600 },
];

for (const size of shortWindows) {
  test(`at ${size.width} × ${size.height} Home scrolls in its panel, not the window`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("/home-window.html");
    const lastRow = page.getByText("Run 10", { exact: true });
    await expect(lastRow).toBeAttached();

    const document = await page.evaluate(() => ({
      scrollHeight: window.document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(document.scrollHeight).toBe(document.innerHeight);

    await lastRow.scrollIntoViewIfNeeded();
    await expect(lastRow).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const panel = page.locator("[data-rail-entry-page]");
    expect(await panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  });
}
