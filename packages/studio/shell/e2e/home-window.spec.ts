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
  { width: 900, height: 500 },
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

  // HAL-22787: the Spend card's MonthBars has absolute screen-reader text below the fold. Placed
  // against the window, it made the document taller, so wheeling past the page's end slid the
  // window, frame and all, up.
  test(`at ${size.width} × ${size.height} wheeling past Home's end leaves the window still`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("/home-window.html");
    await expect(page.getByRole("img", { name: "Acme spend" })).toBeAttached();

    const document = await page.evaluate(() => ({
      scrollHeight: window.document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(document.scrollHeight).toBe(document.innerHeight);

    const panel = page.locator("[data-rail-entry-page]");
    const box = await panel.boundingBox();
    if (box === null) throw new Error("Home's page has no box.");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 5000);
    await expect
      .poll(() =>
        panel.evaluate(
          (element) => element.scrollHeight - element.clientHeight - element.scrollTop,
        ),
      )
      .toBeLessThanOrEqual(1);
    await page.mouse.wheel(0, 5000);
    await page.mouse.wheel(0, 5000);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}
