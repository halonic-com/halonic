import { expect, type Page, test } from "@playwright/test";

/**
 * The phone's bars on a short phone (`shell.phone-bars`, HAL-22592). At 568px high, an iPhone SE,
 * the top bar and the bottom navigation stay on screen and only the page scrolls; at 380px, under
 * `cramped` (25em), the whole column scrolls, bars included. jsdom has no layout, so a real
 * Chromium and WebKit check it. Playwright has no `verifies()`; `phone-bars.test.tsx` names the
 * requirement.
 */

/** Where the top bar and the bottom navigation are, in px from the window's top. */
async function bars(page: Page): Promise<{ top: number; bottom: number }> {
  const topBar = await page.locator('[data-layout="phone"] header').first().boundingBox();
  const navigation = await page.getByRole("navigation", { name: "Places" }).boundingBox();
  if (topBar === null || navigation === null) {
    throw new Error("The phone's bars aren't drawn.");
  }
  return { top: topBar.y, bottom: navigation.y + navigation.height };
}

test("at 320 × 568 the bars stay on screen while the page scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/bottom-navigation.html?long");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  expect(await bars(page)).toEqual({ top: 0, bottom: 568 });

  const main = page.locator("main");
  await main.evaluate((element) => {
    element.scrollTop = 400;
  });
  expect(await main.evaluate((element) => element.scrollTop)).toBe(400);
  expect(await bars(page)).toEqual({ top: 0, bottom: 568 });
});

// The page's `sr-only` line below the fold is absolutely placed: held by `main`, it leaves the
// document the window's height, so the window itself never scrolls the bars away (HAL-22659).
test("at 320 × 568 an sr-only line below the fold doesn't make the window scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/bottom-navigation.html?long");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  const document = await page.evaluate(() => ({
    scrollHeight: window.document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  expect(document.scrollHeight).toBe(document.innerHeight);
  await page.evaluate(() => window.scrollTo(0, 300));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await bars(page)).toEqual({ top: 0, bottom: 568 });
});

test("at 320 × 380 the column scrolls as one, bars included", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 380 });
  await page.goto("/bottom-navigation.html?long");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  expect(await bars(page).then((at) => at.bottom)).toBeGreaterThan(380);

  // The column that scrolls is the nearest of main's ancestors with room to scroll, so the test
  // doesn't depend on how many wrappers the frame puts around main.
  const scrolledColumn = await page.locator("main").evaluate((main) => {
    for (let element = main.parentElement; element !== null; element = element.parentElement) {
      if (
        getComputedStyle(element).overflowY === "auto" &&
        element.scrollHeight > element.clientHeight
      ) {
        element.scrollTop = element.scrollHeight;
        return true;
      }
    }
    return false;
  });
  expect(scrolledColumn).toBe(true);
  const scrolled = await bars(page);
  expect(scrolled.top).toBeLessThan(0);
  expect(scrolled.bottom).toBeCloseTo(380, 0);
});
