import { expect, test } from "@playwright/test";

/**
 * The billing banner of a served Studio (HAL-22118, S4-16 as board 10's round 5 draws it), for the
 * design check: `billing-banner-<state>-<width>-<light|dark>.png`, on a desktop and a 390 px phone
 * (docs/guides/e2e-screenshots.md). Nothing may scroll sideways on the phone.
 */
const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

const states = [
  { name: "payment_failed", button: "Update card" },
  { name: "trial_ends", button: "Manage plan" },
  { name: "no_plan", button: "Choose a plan" },
] as const;

for (const size of sizes) {
  for (const scheme of ["light", "dark"] as const) {
    for (const state of states) {
      test(`billing banner, ${state.name}, ${size.width}, ${scheme}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(`/billing-banner.html?state=${state.name}`);
        await expect(page.getByRole("button", { name: state.button })).toBeVisible();
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(sideways, "nothing scrolls sideways").toBe(false);
        await page.screenshot({
          path: `test-results/screenshots/billing-banner-${state.name.replace("_", "-")}-${size.width}-${scheme}.png`,
          fullPage: true,
        });
      });
    }
  }
}
