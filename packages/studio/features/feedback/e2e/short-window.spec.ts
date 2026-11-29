import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * The Send feedback dialog in a short window (HAL-21364): with the "Studio is offline" or "Studio
 * isn't connected to Paperclip" notice, an 800 × 600 window used to scroll the notice and the
 * footnote under the footer. The crop box gives way instead, down to 96 px, and stays 220 px high
 * in a window 720 px or taller. The page's crop is 1600 × 900.
 */
const cropShape = 1600 / 900;

/** The element's box on the page, which every visible element here has. */
async function bounds(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("the element isn't laid out");
  return box;
}

/** Opens the dialog with `connection` and waits for its crop to be drawn. */
async function openDialog(page: Page, connection: string) {
  await page.goto(`/send.html?connection=${connection}`);
  const dialog = page.getByRole("dialog", { name: "Send feedback" });
  await expect(dialog.getByText("1600 × 900")).toBeVisible();
  return dialog;
}

/** The crop box, and the canvas's shape and fit inside it. */
async function cropFit(dialog: Locator) {
  const box = await bounds(dialog.locator("[data-feedback-crop]"));
  const canvas = await bounds(dialog.locator("[data-feedback-crop] canvas"));
  return { box, canvas, shape: canvas.width / canvas.height };
}

for (const connection of ["not-connected", "offline"]) {
  test(`at 800 × 600, ${connection}, the notice and the footnote stay above the footer`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    const dialog = await openDialog(page, connection);
    const notice = dialog.locator("[data-feedback-send] > .order-4");
    await expect(notice).not.toBeEmpty();

    // Nothing in the body is left to scroll to.
    const body = dialog.locator("[data-feedback-send]").locator("..");
    const scroll = await body.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(scroll.scrollHeight).toBe(scroll.clientHeight);

    // The notice and the footnote lie wholly above Cancel and Send.
    const buttonsTop = Math.min(
      (await bounds(dialog.getByRole("button", { name: "Cancel" }))).y,
      (await bounds(dialog.getByRole("button", { name: "Send", exact: true }))).y,
    );
    const footnote = dialog.getByText("Goes to Acme apps", { exact: false });
    for (const part of [notice, footnote]) {
      const box = await bounds(part);
      expect(box.y + box.height).toBeLessThanOrEqual(buttonsTop + 0.5);
    }

    // The crop box gave way to 100 px, and the crop keeps its shape inside it.
    const fit = await cropFit(dialog);
    expect(fit.box.height).toBeCloseTo(100, 0);
    expect(fit.canvas.height).toBeLessThanOrEqual(fit.box.height + 0.5);
    expect(fit.canvas.width).toBeLessThanOrEqual(fit.box.width + 0.5);
    expect(fit.shape).toBeCloseTo(cropShape, 1);
    await page.screenshot({
      path: `test-results/screenshots/feedback-800x600-${connection}.png`,
      animations: "disabled",
    });
  });
}

test("at 1440 × 900 the crop box is still 220 px high", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const dialog = await openDialog(page, "not-connected");
  const fit = await cropFit(dialog);
  expect(fit.box.height).toBeCloseTo(220, 0);
  expect(fit.canvas.height).toBeCloseTo(220, 0);
  expect(fit.shape).toBeCloseTo(cropShape, 1);
});
