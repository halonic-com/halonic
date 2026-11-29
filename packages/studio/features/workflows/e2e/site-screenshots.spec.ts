import { expect, test } from "@playwright/test";

/**
 * Pictures of Studio for halonic.dev (HAL-10732): the run page of a made-up Review pull request
 * run, and the Inbox card that asks "Publish the review?". Unlike the reviewer's screenshots in
 * `screenshots.spec.ts` they are cropped to the screen's content, at 2x, with names that don't
 * change: `run-steps-{light,dark}.png`, `run-steps-narrow-{light,dark}.png` (520 px wide, for the
 * site's narrow step 2, HAL-11346), `approval-{light,dark}.png`, and the workflow page's
 * `workflow-window-{light,dark}.png` and `workflow-canvas-{light,dark}.png` (HAL-21581).
 * CI's `e2e` job uploads them in the `studio-screenshots` artifact. All data is invented.
 */

const screens = [
  { name: "run-steps", page: "/run-steps.html", shown: /Publish the review\?/, width: 1440 },
  // The site shows the run page in a column about 340 px wide (HAL-11346): at 520 px the Details
  // block sits below the steps, as in the app.
  { name: "run-steps-narrow", page: "/run-steps.html", shown: /Publish the review\?/, width: 520 },
  { name: "approval", page: "/approval.html", shown: /Publish the review\?/, width: 1440 },
] as const;
const schemes = ["light", "dark"] as const;

test.use({ deviceScaleFactor: 2 });

for (const screen of screens) {
  for (const scheme of schemes) {
    test(`${screen.name} for the site, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: screen.width, height: 900 });
      const problems: string[] = [];
      page.on("pageerror", (error) =>
        problems.push(`${error.message} @ ${(error.stack ?? "").slice(0, 600)}`),
      );
      page.on("console", (message) =>
        problems.push(`console ${message.type()}: ${message.text()}`),
      );
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(screen.page);
      const shot = page.locator("#shot");
      await expect(
        shot.getByText(screen.shown).first(),
        problems.join("; ") || "the page threw nothing",
      ).toBeVisible();
      // The card focuses its title when it opens: that ring is for a keyboard, not a picture.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await shot.screenshot({ path: `test-results/screenshots/${screen.name}-${scheme}.png` });
    });
  }
}

/**
 * The workflow page of the site's Review pull request workflow (HAL-21581), in the real window and
 * with the app's own Inter: `workflow-window-{light,dark}.png` is the 1280 × 800 window, and
 * `workflow-canvas-{light,dark}.png` the canvas alone at 600 × 420, the width the site gives it.
 */
for (const scheme of schemes) {
  test(`workflow page for the site, ${scheme}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        console.log(`console ${message.type()}: ${message.text()}`);
      }
    });
    await page.emulateMedia({ colorScheme: scheme });
    const canvas = page.getByRole("group", { name: "Workflow canvas" });
    const open = async () => {
      await page.goto("/site-workflow.html");
      // The card's own words, not the arrows' hidden names, which say the same for a screen reader.
      const shown = canvas
        .locator('[data-step="approve"]')
        .getByText("Publish the review?", { exact: true });
      // A picture of what the page drew instead, when it isn't there, for the artifact.
      await expect(shown)
        .toBeVisible()
        .catch(async (error: unknown) => {
          await page.screenshot({
            path: `test-results/screenshots/workflow-not-shown-${scheme}.png`,
          });
          throw error;
        });
      const cards = canvas.locator("[data-step]");
      await expect(cards).toHaveCount(5);
      await expect(canvas.locator('[data-step][aria-pressed="true"]')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const inter = await page.evaluate(() =>
        [...document.fonts].some(
          (face) =>
            face.family.replaceAll('"', "") === "Inter Variable" && face.status === "loaded",
        ),
      );
      expect(inter, "the app's Inter is loaded").toBe(true);
      // The page focuses its heading when it opens: that ring is for a keyboard, not a picture.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const room = await canvas.boundingBox();
      for (const card of await cards.all()) {
        const box = await card.boundingBox();
        const inside =
          room !== null &&
          box !== null &&
          box.x >= room.x &&
          box.y >= room.y &&
          box.x + box.width <= room.x + room.width &&
          box.y + box.height <= room.y + room.height;
        expect(inside, `${await card.getAttribute("data-step")} is on the canvas`).toBe(true);
      }
    };

    await page.setViewportSize({ width: 1280, height: 800 });
    await open();
    await page.screenshot({ path: `test-results/screenshots/workflow-window-${scheme}.png` });

    // The canvas fits the steps to its size when it opens, so the window is sized to give it
    // 600 × 420 and the page opened again. The canvas doesn't grow pixel for pixel with the window
    // (the columns beside it take a share), so each try steps by how much the last one moved it.
    const size = { width: 960, height: 620 };
    let last: { readonly window: number; readonly canvas: number } | undefined;
    for (let tries = 0; tries < 6; tries++) {
      await page.setViewportSize(size);
      await open();
      const box = await canvas.boundingBox();
      if (box === null) throw new Error("The canvas has no box.");
      const width = Math.round(box.width);
      if (width === 600 && Math.round(box.height) === 420) break;
      const moved = last === undefined ? 0 : (width - last.canvas) / (size.width - last.window);
      const share = Number.isFinite(moved) && moved > 0 ? moved : 1;
      last = { window: size.width, canvas: width };
      size.width += Math.round((600 - width) / share);
      size.height += 420 - Math.round(box.height);
    }
    const box = await canvas.boundingBox();
    expect([Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)]).toEqual([600, 420]);
    await canvas.screenshot({ path: `test-results/screenshots/workflow-canvas-${scheme}.png` });
    expect(errors, "the page threw nothing").toEqual([]);
  });
}
