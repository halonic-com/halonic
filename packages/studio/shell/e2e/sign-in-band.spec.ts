import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * In the Studio window the sign-in band lies right under the window tabs, so it takes the panel's
 * fill and the active tab still joins its page, in light and dark (HAL-21279, post-merge check
 * HAL-21269). jsdom has no styles, so a real browser reads the colours. Playwright has no
 * `verifies()`; the jsdom tests in `frame-tabs.test.tsx` and the kit's `sign-in-prompt.test.tsx`
 * name the requirements.
 */
const wide = { width: 1440, height: 900 };

async function fill(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor);
}

async function openWindow(page: Page, theme: "light" | "dark") {
  await page.setViewportSize(wide);
  await page.goto("/sign-in-band.html");
  const band = page.getByRole("region", { name: "Sign-ins" });
  await expect(band).toBeVisible();
  await page.evaluate((name) => {
    document.documentElement.setAttribute("data-theme", name);
    // Colours may ease to the theme's; reading a style starts those transitions, and finishing
    // them reads the new colours at once, without waiting. An endless one, such as the engine's
    // starting spinner, can't be finished and changes no fill, so it's left running.
    getComputedStyle(document.documentElement).color;
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY) {
        animation.finish();
      }
    }
  }, theme);
  return band;
}

for (const theme of ["light", "dark"] as const) {
  test(`at 1440px in ${theme} the band under the active tab has the tab's fill`, async ({
    page,
  }) => {
    const band = await openWindow(page, theme);
    const activeTab = page.getByRole("tab", { selected: true });
    const tabBox = await activeTab.boundingBox();
    const bandBox = await band.boundingBox();
    // The active tab's foot runs 1px over the panel's top line (HAL-21213), so the band starts
    // right at it or 1px above it.
    const tabFoot = (tabBox?.y ?? 0) + (tabBox?.height ?? 0);
    expect(Math.abs((bandBox?.y ?? Number.NaN) - tabFoot)).toBeLessThanOrEqual(1);
    expect(await fill(band)).toBe(await fill(activeTab));
    expect(await fill(band)).toBe(await fill(page.locator("[data-framed-panel]")));
  });
}
