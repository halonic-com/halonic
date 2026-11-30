import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * The phone tab bar (`kit.phone-tab-bar`) laid out in a real Chromium and WebKit; jsdom has no
 * layout, so its unit test can only read class names (HAL-21386).
 *
 * - The running dot is 6 × 6px, centred on the icon's top right corner. It used to take the
 *   icon's 20px, because the icon's wrapper sized every child, and hid the Runs icon.
 * - A count keeps its 20px box beside the icon, inside the 56 × 28px pill (HAL-19399 G13).
 * - A tab is as wide as its name before the free room is shared, so five names, "Messenger" among
 *   them, show whole in a 320px window. Names that fit the pill still share the width equally.
 * - In a 195px window, what 400 % zoom leaves of a 780px one, nothing scrolls sideways and every
 *   pill, a counted one too, fits inside its tab (HAL-13895, HAL-20667).
 */

/** The element's box on the page, which every visible element here has. */
async function bounds(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("the element isn't laid out");
  return box;
}

/** Opens the page with four or five tabs and waits for the bar, drawn in Inter. */
async function openBar(page: Page, tabs: "four" | "five", width: number) {
  await page.setViewportSize({ width, height: 640 });
  await page.goto(`/phone-tab-bar.html?tabs=${tabs}`);
  const bar = page.getByRole("navigation", { name: "Places" });
  await expect(bar.locator('[aria-current="page"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return bar;
}

/** Each tab's width, and its name's own width beside the box that would cut it. */
async function tabWidths(bar: Locator) {
  return bar.getByRole("link").evaluateAll((links) =>
    links.map((link) => {
      const label = link.querySelector(":scope > span:last-child");
      if (label === null) throw new Error("the tab has no label");
      const words = document.createRange();
      words.selectNodeContents(label);
      return {
        name: label.textContent,
        tab: link.getBoundingClientRect().width,
        end: link.getBoundingClientRect().right,
        label: label.getBoundingClientRect().width,
        words: words.getBoundingClientRect().width,
      };
    }),
  );
}

/** How far the page and the bar could be scrolled sideways. */
async function sidewaysRoom(page: Page, bar: Locator) {
  const pageRoom = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  const barRoom = await bar.evaluate((element) => element.scrollWidth - element.clientWidth);
  return { page: pageRoom, bar: barRoom };
}

test("the running dot is 6 × 6px on the icon's corner and the icon shows", async ({ page }) => {
  const bar = await openBar(page, "four", 320);
  const runs = bar.getByRole("link", { name: "Runs, 1 running" });
  const icon = await bounds(runs.locator("svg"));
  const dot = await bounds(runs.locator('span[aria-hidden="true"]'));

  expect(icon.width).toBeCloseTo(20, 1);
  expect(icon.height).toBeCloseTo(20, 1);
  expect(dot.width).toBeCloseTo(6, 1);
  expect(dot.height).toBeCloseTo(6, 1);
  // Centred on the icon's top right corner.
  expect(dot.x + dot.width / 2).toBeCloseTo(icon.x + icon.width, 1);
  expect(dot.y + dot.height / 2).toBeCloseTo(icon.y, 1);

  // The middle of the icon isn't under the dot.
  const middleIsDot = await runs.evaluate((link) => {
    const drawing = link.querySelector("svg")?.getBoundingClientRect();
    if (drawing === undefined) throw new Error("the tab has no icon");
    const top = document.elementFromPoint(
      drawing.x + drawing.width / 2,
      drawing.y + drawing.height / 2,
    );
    return top?.closest('span[aria-hidden="true"]') !== null;
  });
  expect(middleIsDot).toBe(false);
});

test("a count keeps its 20px box beside the icon, inside the pill", async ({ page }) => {
  const bar = await openBar(page, "four", 320);
  const inbox = bar.getByRole("link", { name: "Inbox, 3 waiting" });
  const pill = await bounds(inbox.locator("span").first());
  const icon = await bounds(inbox.locator("svg"));
  const count = await bounds(inbox.locator('span[aria-hidden="true"]').first());

  expect(pill.width).toBeCloseTo(56, 1);
  expect(pill.height).toBeCloseTo(28, 1);
  expect(icon.width).toBeCloseTo(20, 1);
  expect(count.width).toBeCloseTo(20, 1);
  expect(count.height).toBeCloseTo(20, 1);
  // 6px, the icon, a 2px ring, the count, a 2px ring, 6px.
  expect(icon.x - pill.x).toBeCloseTo(6, 1);
  expect(count.x - (icon.x + icon.width)).toBeCloseTo(2, 1);
  expect(pill.x + pill.width - (count.x + count.width)).toBeCloseTo(8, 1);
  expect(count.y).toBeCloseTo(icon.y, 1);
});

test("five tabs' names show whole at 320px", async ({ page }) => {
  const bar = await openBar(page, "five", 320);
  const tabs = await tabWidths(bar);

  expect(tabs.map((tab) => tab.name)).toEqual(["Home", "Messenger", "Inbox", "Runs", "More"]);
  for (const tab of tabs) {
    // A name is cut when its words are wider than its box.
    expect(tab.words, `"${tab.name}" is cut`).toBeLessThanOrEqual(tab.label + 0.5);
    // The pill is never narrower than its 56px while there is room.
    expect(tab.tab, `${tab.name}'s tab`).toBeGreaterThanOrEqual(56);
  }
  expect(await sidewaysRoom(page, bar)).toEqual({ page: 0, bar: 0 });
});

test("tabs whose names fit the pill share the width equally", async ({ page }) => {
  const bar = await openBar(page, "four", 320);
  const tabs = await tabWidths(bar);

  expect(tabs).toHaveLength(4);
  for (const tab of tabs) {
    expect(tab.tab, `${tab.name}'s tab`).toBeCloseTo(80, 1);
  }
});

for (const tabs of ["four", "five"] as const) {
  test(`nothing scrolls sideways at 195px with ${tabs} tabs`, async ({ page }) => {
    const bar = await openBar(page, tabs, 195);

    expect(await sidewaysRoom(page, bar)).toEqual({ page: 0, bar: 0 });
    for (const tab of await tabWidths(bar)) {
      expect(tab.end, `${tab.name}'s tab`).toBeLessThanOrEqual(195.5);
    }
    // A counted pill has no minimum width, so it shrinks with its tab too (HAL-20667).
    const pills = await bar.getByRole("link").evaluateAll((links) =>
      links.map((link) => {
        const pill = link.querySelector(":scope > span:first-child");
        if (pill === null) throw new Error("the tab has no pill");
        const tabBox = link.getBoundingClientRect();
        const pillBox = pill.getBoundingClientRect();
        return {
          name: link.getAttribute("aria-label"),
          start: pillBox.left - tabBox.left,
          end: tabBox.right - pillBox.right,
        };
      }),
    );
    for (const pill of pills) {
      expect(pill.start, `${pill.name}'s pill`).toBeGreaterThanOrEqual(-0.5);
      expect(pill.end, `${pill.name}'s pill`).toBeGreaterThanOrEqual(-0.5);
    }
    // A cut name is still whole for a screen reader.
    if (tabs === "five") {
      await expect(bar.getByRole("link", { name: "Messenger, 2 unread" })).toBeVisible();
    }
  });
}
