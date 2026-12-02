import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * A Needs you or Done list longer than its column scrolls inside the list, and the window itself
 * never scrolls: the rows' absolute parts (the `sr-only` "new", **Mark as read**, the avatar's dot)
 * are held by the list's scroller, so they are clipped with it (HAL-22735, look check HAL-22730).
 * jsdom has no layout, so a real Chromium and WebKit check it. Playwright has no `verifies()`;
 * `inbox-page-parts.test.ts` names the requirement.
 */

/** The document's height and how far the window scrolled after being asked to scroll 500px. */
async function windowScroll(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 500));
  return page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollY: window.scrollY,
  }));
}

/** The last row is reachable by scrolling the list, with the window left where it was. */
async function expectLastRowReachable(page: Page, rows: Locator): Promise<void> {
  const last = rows.last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

const windows = [
  { name: "Studio's window at 1280 × 800", size: { width: 1280, height: 800 }, query: "" },
  { name: "Studio's window at 900 × 500", size: { width: 900, height: 500 }, query: "" },
  { name: "the Inbox's own window", size: { width: 1280, height: 800 }, query: "?framed" },
  { name: "one pane at a time", size: { width: 640, height: 800 }, query: "?onePane" },
];

for (const shown of windows) {
  test(`in ${shown.name} 12 waiting items scroll in the list, not the window`, async ({ page }) => {
    await page.setViewportSize(shown.size);
    await page.goto(`/inbox-window.html${shown.query}`);
    const rows = page.locator('[data-inbox-rows] [role="gridcell"]');
    await expect(rows.nth(11)).toBeAttached();

    expect(await windowScroll(page)).toEqual({ scrollHeight: shown.size.height, scrollY: 0 });
    await expectLastRowReachable(page, rows);
  });
}

test("12 done proposals, opened, scroll in the list, not the window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/inbox-window.html?done");
  await page.locator("[data-inbox-rows] summary", { hasText: /^Done$/ }).click();
  const rows = page.locator('[data-inbox-rows] details [role="gridcell"]');
  await expect(rows.nth(11)).toBeAttached();

  expect(await windowScroll(page)).toEqual({ scrollHeight: 800, scrollY: 0 });
  await expectLastRowReachable(page, rows);
});

/** Where the newest row's title starts, at the left of the page. */
async function firstRowTitleX(page: Page): Promise<number> {
  const title = page.locator("[data-inbox-rows]").getByText("Approve reply 12?", { exact: true });
  const box = await title.first().boundingBox();
  if (box === null) throw new Error("The newest row's title has no box.");
  return box.x;
}

/** The colour behind `element`: its own background, else the first ancestor's that has one. */
function groundOf(locator: Locator): Promise<string> {
  return locator.evaluate((element) => {
    for (let at: Element | null = element; at !== null; at = at.parentElement) {
      const colour = getComputedStyle(at).backgroundColor;
      if (colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent") return colour;
    }
    return "none";
  });
}

// HAL-22751: on a phone the served `/?app=inbox` runs edge to edge on one ground, its rows start
// where today's phone Inbox's do, and the open card's title isn't cut.
test("at 390 × 844 the served Inbox alone looks as today's phone Inbox", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inbox-window.html?phone");
  const todayX = await firstRowTitleX(page);

  await page.goto("/inbox-window.html?phone&framed");
  expect(await firstRowTitleX(page)).toBe(todayX);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeInViewport();
  const listGround = await groundOf(page.locator('[data-pane="list"]'));

  await page.locator("[data-inbox-rows]").getByText("Approve reply 12?", { exact: true }).click();
  const item = page.locator('[data-pane="item"]');
  await expect(item).toBeVisible();
  expect(await groundOf(item)).toBe(listGround);
  const look = await item.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      x: element.getBoundingClientRect().x,
      border: style.borderTopWidth,
      radius: style.borderTopLeftRadius,
    };
  });
  expect(look).toEqual({ x: 0, border: "0px", radius: "0px" });
  const titles = item.getByText("Approve reply 12?", { exact: true });
  await expect(titles.first()).toBeVisible();
  const cut = await titles.evaluateAll(
    (elements) => elements.filter((element) => element.scrollWidth > element.clientWidth).length,
  );
  expect(cut).toBe(0);
});
