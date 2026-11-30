import { expect, test } from "@playwright/test";

/**
 * G13's phone tab bar from the first-run polish (HAL-19399), for the house-style check:
 * `first-run-tab-bar-<count>-<light|dark>.png` at 390×844 with a one- and a two-digit count, and
 * 120 shown as "99+" (HAL-20667; docs/guides/e2e-screenshots.md). The tab bar is phone-only, so
 * there is no desktop size.
 */
for (const count of [1, 12, 120]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`first-run tab bar, count ${count}, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/first-run-polish.html?count=${count}`);
      await expect(page.getByRole("navigation")).toBeVisible();
      await page.screenshot({
        path: `test-results/screenshots/first-run-tab-bar-${count}-${scheme}.png`,
        fullPage: true,
      });
    });
  }
}

// The state most people see: Home picked, and the count on an Inbox tab that isn't.
for (const scheme of ["light", "dark"] as const) {
  test(`first-run tab bar, Home picked, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/first-run-polish.html?count=3&picked=home");
    await expect(page.getByRole("navigation")).toBeVisible();
    await page.screenshot({
      path: `test-results/screenshots/first-run-tab-bar-home-${scheme}.png`,
      fullPage: true,
    });
  });
}

// A problems count, its warning mark before the number, grows away from the icon (HAL-20667).
for (const count of [12, 120]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`first-run tab bar, ${count} problems, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/first-run-polish.html?count=${count}&tone=attention`);
      await expect(page.getByRole("navigation")).toBeVisible();
      await page.screenshot({
        path: `test-results/screenshots/first-run-tab-bar-problems-${count}-${scheme}.png`,
        fullPage: true,
      });
    });
  }
}
