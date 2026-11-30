import { expect, type Page, test } from "@playwright/test";

/**
 * A Card's header (`kit.card-head-wrap`) laid out in a real Chromium and WebKit; jsdom has no
 * layout, so the unit test can only read class names (HAL-22250).
 *
 * - In a phone's 390px a title and a note that don't fit on one row stack: the title on one line
 *   at the header's full width, the note under it, left-aligned and 4px below. The note used to
 *   squeeze the title onto two lines ("Payment / account").
 * - A pair that fits keeps its one row, the note at the right end, at 390px and at 1440px.
 * - A title wraps only when it alone is wider than the card.
 */

const pairs = [
  { title: "Payment account", note: "Only owners can change this" },
  { title: "When a customer leaves", note: "Owners can change these" },
] as const;

const longTitle = "What happens to a customer's plan and unused credit when they leave";

/** The kit's font, as theme-font.css names it. */
const inter = '1em "Inter Variable"';

/**
 * Opens the page at a window width and waits for the cards, drawn in Inter.
 *
 * `document.fonts.ready` alone isn't enough: on a first, cold page WebKit resolves it before it
 * has asked for the font, and the cards are then measured in the fallback font, whose narrower
 * note fits beside "Payment account". So the font is asked for by name, and the header is only
 * measured once the page says it has it and a frame has been laid out with it.
 */
async function openCards(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/card-head.html");
  await expect(page.getByRole("region", { name: "Team" })).toBeVisible();
  const drawnInInter = await page.evaluate(async (font) => {
    await document.fonts.load(font);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return document.fonts.check(font);
  }, inter);
  expect(drawnInInter, "the page draws its cards in Inter").toBe(true);
}

/** Where a card's header draws its name and its actions, inside the header's padding. */
async function head(page: Page, title: string) {
  return page.getByRole("region", { name: title }).evaluate((card) => {
    const header = card.firstElementChild;
    const name = header?.firstElementChild;
    const actions = header?.lastElementChild;
    if (!header || !name || !actions || name === actions) {
      throw new Error("the card has no header with a name and actions");
    }
    const style = getComputedStyle(header);
    const box = header.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const actionsBox = actions.getBoundingClientRect();
    return {
      left: box.left + Number.parseFloat(style.paddingLeft),
      right: box.right - Number.parseFloat(style.paddingRight),
      lines: Math.round(nameBox.height / Number.parseFloat(getComputedStyle(name).lineHeight)),
      name: { left: nameBox.left, right: nameBox.right, top: nameBox.top, bottom: nameBox.bottom },
      actions: {
        left: actionsBox.left,
        right: actionsBox.right,
        top: actionsBox.top,
        bottom: actionsBox.bottom,
      },
    };
  });
}

type Head = Awaited<ReturnType<typeof head>>;

/** The name on the first row at the header's full width, the actions under it on the left. */
function expectStacked(found: Head) {
  expect(found.name.left).toBeCloseTo(found.left, 1);
  expect(found.name.right).toBeCloseTo(found.right, 1);
  expect(found.actions.left).toBeCloseTo(found.left, 1);
  expect(found.actions.top - found.name.bottom).toBeCloseTo(4, 1);
}

/** The name and the actions on one row, the actions at the header's right end. */
function expectOneRow(found: Head) {
  expect(found.lines).toBe(1);
  expect(found.name.left).toBeCloseTo(found.left, 1);
  expect(found.actions.right).toBeCloseTo(found.right, 1);
  expect(found.actions.left).toBeGreaterThan(found.name.left);
  expect((found.actions.top + found.actions.bottom) / 2).toBeCloseTo(
    (found.name.top + found.name.bottom) / 2,
    1,
  );
}

for (const { title } of pairs) {
  test(`"${title}" keeps one line at 390px, with its note under it`, async ({ page }) => {
    await openCards(page, 390);
    const found = await head(page, title);
    expect(found.lines).toBe(1);
    expectStacked(found);
  });
}

test("a title and a note that fit share one row at 390px", async ({ page }) => {
  await openCards(page, 390);
  expectOneRow(await head(page, "Team"));
});

test("a title wraps only when it alone is wider than the card", async ({ page }) => {
  await openCards(page, 390);
  const found = await head(page, longTitle);
  expect(found.lines).toBeGreaterThan(1);
  expectStacked(found);
});

test("every header is one row at 1440px, its note at the right end", async ({ page }) => {
  await openCards(page, 1440);
  for (const title of [...pairs.map((pair) => pair.title), "Team", longTitle]) {
    expectOneRow(await head(page, title));
  }
});
