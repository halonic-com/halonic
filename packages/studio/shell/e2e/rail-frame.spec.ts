import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * The rail is the window's first 64px, its 40px buttons 12px in and 4px apart, the first level
 * with the top of the column that holds the tabs and the framed panel, and Settings 10px above the window's bottom edge; the title bar's
 * mark sits on the rail's axis with the words 8px after it, and in a narrow window the Places
 * button does (the approved mockup, v26 on HAL-20617; HAL-20946, look check HAL-20960). jsdom has
 * no layout, so a real browser measures the boxes.
 */
const wide = { width: 1280, height: 800 };
const narrow = { width: 640, height: 800 };
/** The rail's axis: the middle of its 64px. */
const railAxis = 32;
/** The rail names' face and size, as the kit's caption and theme-font.css name them. */
const nameFont = '500 12px "Inter Variable"';

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function box(locator: Locator): Promise<Box> {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element isn't drawn.");
  }
  return found;
}

async function openWindow(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto("/rail-frame.html");
  const rail = page.locator("[data-icon-rail]");
  await expect(rail.getByRole("button", { name: "Settings" })).toBeVisible();
  return rail;
}

test("at 1280px the rail is the window's first 64px, its buttons 12px in and 4px apart", async ({
  page,
}) => {
  const rail = await openWindow(page, wide);

  const railBox = await box(rail);
  expect(railBox.x).toBe(0);
  expect(railBox.width).toBe(64);

  const names = ["Home", "Library", "Inbox", "Settings"];
  const buttons = await Promise.all(
    names.map((name) => box(rail.getByRole("button", { name, exact: true }))),
  );
  for (const button of buttons) {
    expect(button.x).toBe(12);
    expect(button.width).toBe(40);
  }
  const apps = buttons.slice(0, -1);
  for (const [index, button] of apps.slice(1).entries()) {
    expect(button.y - (apps[index]?.y ?? Number.NaN)).toBe(44);
  }
  // The column of the tabs on the frame and the framed panel under them (HAL-21209).
  const column = await box(page.locator("[data-framed-column]"));
  expect(apps[0]?.y).toBe(column.y);
  const settings = buttons.at(-1);
  expect((settings?.y ?? 0) + (settings?.height ?? 0)).toBe(wide.height - 10);
});

test("at 1280px the title bar's mark sits on the rail's axis, the words 8px after it", async ({
  page,
}) => {
  await openWindow(page, wide);
  const brand = page.locator("[data-title-bar-brand]");
  const mark = await box(brand.locator("svg").first());
  expect(mark.x + mark.width / 2).toBe(railAxis);
  const words = await box(brand.getByText("Halonic Studio"));
  expect(words.x).toBe(mark.x + mark.width + 8);
});

test("at 1280px the active tab starts where the framed panel does", async ({ page }) => {
  await openWindow(page, wide);
  const panel = await box(page.locator("[data-framed-panel]"));
  const tab = await box(page.getByRole("tab", { selected: true }));
  expect(tab.x).toBe(panel.x);
});

test("at 1280px the tabs sit on the frame, so the active tab's fill differs from their ground", async ({
  page,
}) => {
  await openWindow(page, wide);
  const fill = (locator: Locator) =>
    locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  const frame = await fill(page.locator("[data-layout]"));
  const activeTab = await fill(page.getByRole("tab", { selected: true }));
  // What shows under the tabs: the fill of the row's nearest ancestor that has one. Inside the
  // framed panel, as before HAL-21209, that was the panel's own fill.
  const ground = await page.locator("[data-panel-tabs]").evaluate((row) => {
    for (let element = row.parentElement; element !== null; element = element.parentElement) {
      const background = getComputedStyle(element).backgroundColor;
      if (background !== "rgba(0, 0, 0, 0)") return background;
    }
    return "none";
  });
  expect(ground).toBe(frame);
  expect(activeTab).toBe(await fill(page.locator("[data-framed-panel]")));
  expect(activeTab).not.toBe(ground);
});

test("the framed panel's top stays put when the window narrows and the tabs fold", async ({
  page,
}) => {
  await openWindow(page, wide);
  const wideTop = (await box(page.locator("[data-framed-panel]"))).y;
  await page.setViewportSize(narrow);
  await expect(page.getByRole("tab")).toHaveCount(0);
  expect((await box(page.locator("[data-framed-panel]"))).y).toBe(wideTop);
});

test("at 640px the Places button sits on the rail's axis", async ({ page }) => {
  const rail = await box(await openWindow(page, narrow));
  const places = await box(page.locator("header").getByRole("button", { name: "Places" }));
  // The rail shows names there, so it is 72px wide (HAL-22659).
  expect(rail.width).toBe(72);
  expect(places.x + places.width / 2).toBe(rail.x + rail.width / 2);
});

test("in a short window at 640px the Places button sits on the 64px rail's axis", async ({
  page,
}) => {
  const rail = await box(await openWindow(page, { width: 640, height: 360 }));
  const places = await box(page.locator("header").getByRole("button", { name: "Places" }));
  expect(rail.width).toBe(64);
  expect(places.x + places.width / 2).toBe(rail.x + rail.width / 2);
});

/**
 * `shell.rail-tablet`: at a tablet's width each name sits under its button, inside the rail's
 * 72px with no text cut off, and the next button starts below it. Messenger is the longest name.
 * The jsdom test in `studio-rail-tablet.test.tsx` names the requirement; the capture is attached
 * to the report.
 */
test("at 768px each entry's name sits under its icon, inside the rail", async ({
  page,
}, testInfo) => {
  const rail = await openWindow(page, { width: 768, height: 800 });
  const railBox = await box(rail);
  const names = ["Home", "Library", "Inbox", "Runs", "Changes", "Messenger", "Settings"];
  let below = 0;
  for (const name of names) {
    const button = await box(rail.getByRole("button", { name, exact: true }));
    const label = rail.locator("[data-rail-name]", { hasText: name });
    const shown = await box(label);
    expect(button.y).toBeGreaterThanOrEqual(below);
    expect(shown.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(shown.x).toBeGreaterThanOrEqual(0);
    expect(shown.x + shown.width).toBeLessThanOrEqual(railBox.x + railBox.width);
    // The box stays inside the rail even when its text overflows it, so the text is measured too.
    const overflow = await label.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    below = shown.y + shown.height;
  }
  await testInfo.attach("rail at 768px", {
    body: await rail.screenshot(),
    contentType: "image/png",
  });
});

/**
 * The name's own text, not its box, which `max-w-full` holds to the rail: "Messenger" was 66px in
 * a 64px rail and crossed into the panel (look check HAL-22653). A `Range` measures the glyphs,
 * and only once the page has Inter: `font-display: swap` draws the fallback first, and the
 * runner's fallback can be narrower, which let that overflow pass (HAL-22678).
 */
test("at 768px the text of every name keeps 2px or more from each edge of the rail", async ({
  page,
}) => {
  const rail = await openWindow(page, { width: 768, height: 800 });
  const railBox = await box(rail);
  await expect(rail.locator("[data-rail-name]", { hasText: "Messenger" })).toBeVisible();
  const drawnInInter = await page.evaluate(async (font) => {
    // `check` is true when no face matches the family at all; `load` then resolves empty.
    const faces = await document.fonts.load(font);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return faces.length > 0 && document.fonts.check(font);
  }, nameFont);
  expect(drawnInInter, "the page draws the rail's names in Inter").toBe(true);
  const texts = await rail.locator("[data-rail-name]").evaluateAll((names) =>
    names.map((name) => {
      const range = document.createRange();
      range.selectNodeContents(name);
      const { left, right } = range.getBoundingClientRect();
      return { name: name.textContent, left, right };
    }),
  );
  for (const text of texts) {
    expect(text.left - railBox.x, text.name ?? "").toBeGreaterThanOrEqual(2);
    expect(railBox.x + railBox.width - text.right, text.name ?? "").toBeGreaterThanOrEqual(2);
  }
});

test("at 768px a click on an entry's name opens it, as one on its icon does", async ({ page }) => {
  const rail = await openWindow(page, { width: 768, height: 800 });
  const name = await box(rail.locator("[data-rail-name]", { hasText: "Library" }));

  await page.mouse.click(name.x + name.width / 2, name.y + name.height / 2);
  await expect(rail.getByRole("button", { name: "Library", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

/**
 * The name's tap area spans the whole 72px rail, so a tap near either edge, beside a long name's
 * outer pixels, opens the entry too (HAL-22678).
 */
test("at 768px a click 2px inside either edge of the rail, at a name's height, opens the entry", async ({
  page,
}) => {
  const rail = await openWindow(page, { width: 768, height: 800 });
  const railBox = await box(rail);
  const edges = [
    { entry: "Library", x: railBox.x + 2 },
    { entry: "Inbox", x: railBox.x + railBox.width - 2 },
  ];
  for (const { entry, x } of edges) {
    const name = await box(rail.locator("[data-rail-name]", { hasText: entry }));
    await page.mouse.click(x, name.y + name.height / 2);
    await expect(rail.getByRole("button", { name: entry, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});

test("in a short window at 640px the rail shows no names and Settings stays inside", async ({
  page,
}) => {
  const short = { width: 640, height: 360 };
  const rail = await openWindow(page, short);

  await expect(rail.locator("[data-rail-name]")).toHaveCount(0);
  const settings = await box(rail.getByRole("button", { name: "Settings" }));
  expect(settings.y + settings.height).toBeLessThanOrEqual(short.height);
});

/** The WCAG relative luminance of a computed `rgb(r, g, b)` colour. */
function luminance(colour: string): number {
  const channels =
    colour
      .match(/\d+(\.\d+)?/g)
      ?.slice(0, 3)
      .map(Number) ?? [];
  if (channels.length !== 3) {
    throw new Error(`"${colour}" isn't an rgb() colour.`);
  }
  const [red = 0, green = 0, blue = 0] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The WCAG contrast of two computed colours. */
function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

async function selectedHomeInDark(page: Page) {
  const rail = await openWindow(page, wide);
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-theme", "dark");
    // The buttons' colours ease to the dark theme's; reading a style starts those transitions,
    // and finishing them reads the dark colours at once, without waiting.
    getComputedStyle(document.documentElement).color;
    for (const animation of document.getAnimations()) {
      animation.finish();
    }
  });
  const home = rail.getByRole("button", { name: "Home", exact: true });
  return { home, solid: home.locator('[data-place-icon="home-filled"] path[fill="currentColor"]') };
}

/**
 * `shell.rail-dot-seat`: the white dot lies on the selected drawing's dark glass in dark too, not
 * on a fill in the near-white text colour, and the drawing's edge keeps the text colour so the
 * drawing reads on the dark circle (HAL-21048, post-merge check HAL-21037). Playwright has no
 * `verifies()`; the jsdom test in `icon-rail.test.tsx` names the requirement.
 */
test("at 1280px in dark the white dot reads at 3:1 or more on the selected drawing", async ({
  page,
}) => {
  const { solid } = await selectedHomeInDark(page);
  const fill = await solid.evaluate((path) => getComputedStyle(path).fill);
  expect(fill).toBe("rgb(10, 22, 48)");
  expect(contrast("rgb(255, 255, 255)", fill)).toBeGreaterThanOrEqual(3);
});

test("at 1280px in dark the selected drawing's edge reads at 3:1 or more on its circle", async ({
  page,
}) => {
  const { home, solid } = await selectedHomeInDark(page);
  const edge = await solid.evaluate((path) => getComputedStyle(path).stroke);
  const circle = await home.evaluate((button) => getComputedStyle(button).backgroundColor);
  expect(circle).toBe("rgb(13, 28, 62)");
  expect(contrast(edge, circle)).toBeGreaterThanOrEqual(3);
});

/** Selects an entry, then switches the window to a theme and finishes the colours' easing. */
async function selected(page: Page, name: string, theme: "light" | "dark") {
  const rail = await openWindow(page, wide);
  const button = rail.getByRole("button", { name, exact: true });
  await button.click();
  await page.evaluate((chosen) => {
    document.documentElement.setAttribute("data-theme", chosen);
    getComputedStyle(document.documentElement).color;
    for (const animation of document.getAnimations()) {
      animation.finish();
    }
  }, theme);
  const glass = button.locator("[data-rail-glass]");
  await expect(glass).toBeVisible();
  // The marks lie over the drawing, on the same cell, not in a second grid row below it.
  expect(await box(glass.locator("[data-rail-marks] svg"))).toEqual(
    await box(glass.locator('[data-place-icon$="-filled"]')),
  );
  return {
    fill: await glass
      .locator('path[fill="currentColor"]')
      .evaluate((path) => getComputedStyle(path).fill),
    marks: await glass
      .locator("[data-rail-marks] path")
      .evaluate((path) => getComputedStyle(path).stroke),
  };
}

/**
 * `shell.rail-inner-mark`: in dark the selected drawing's inner marks are drawn in the text
 * colour over the glass, not left as cut-outs that show the equally dark circle (HAL-21085);
 * in light the line over them is see-through, so light looks as before. The jsdom test in
 * `icon-rail.test.tsx` names the requirement.
 */
for (const name of ["Runs", "Changes", "Inbox"]) {
  test(`at 1280px in dark the inner mark of ${name} reads at 3:1 or more on the glass`, async ({
    page,
  }) => {
    const { fill, marks } = await selected(page, name, "dark");
    expect(fill).toBe("rgb(10, 22, 48)");
    expect(contrast(marks, fill)).toBeGreaterThanOrEqual(3);
  });
}

test("at 1280px in light the line over the selected drawing is see-through", async ({ page }) => {
  const { marks } = await selected(page, "Inbox", "light");
  expect(marks).toBe("rgba(0, 0, 0, 0)");
});

test("at 1280px on a place with its own list, one list column sits between the rail and the panel", async ({
  page,
}) => {
  await page.setViewportSize(wide);
  await page.goto("/rail-frame.html?place=changes");
  const lists = page.locator("[data-changes-list]");
  await expect(lists.first()).toBeVisible();
  await expect(lists).toHaveCount(1);
  await expect(page.locator('nav[aria-label="Places"]')).toHaveCount(0);
  const column = await box(page.locator('[data-place-list="changes"]'));
  const panel = await box(page.locator("[data-framed-panel]"));
  expect(column.x).toBeGreaterThanOrEqual(64);
  expect(column.width).toBeLessThanOrEqual(380);
  expect(panel.x).toBeGreaterThanOrEqual(column.x + column.width);
  // The page has the rest of the window: the Changes merge tiles need 32rem beside each other.
  expect(panel.width).toBeGreaterThanOrEqual(780);
  expect(await box(lists.first())).toMatchObject({ x: column.x });
});

test("at 1280px on Home with a feature's view, one list column sits between the rail and the panel", async ({
  page,
}) => {
  await page.setViewportSize(wide);
  await page.goto("/rail-frame.html?home=chats");
  const lists = page.locator("[data-chats-list]");
  await expect(lists.first()).toBeVisible();
  await expect(lists).toHaveCount(1);
  await expect(page.locator('nav[aria-label="Places"]')).toHaveCount(0);
  const column = await box(page.locator('[data-place-list="home"]'));
  const panels = page.locator("[data-framed-panel]");
  // The page is the content pane alone: no framed panel of Home's own inside the window's.
  await expect(panels).toHaveCount(1);
  const panel = await box(panels);
  expect(column.x).toBeGreaterThanOrEqual(64);
  expect(column.width).toBeLessThanOrEqual(380);
  expect(panel.x).toBeGreaterThanOrEqual(column.x + column.width);
  const pane = await box(page.locator("[data-chats-pane]"));
  expect(pane.x).toBeGreaterThanOrEqual(panel.x);
  expect(pane.width).toBeGreaterThanOrEqual(780);
  expect(await box(lists.first())).toMatchObject({ x: column.x });
});

test("on Home the open item stays when the window crosses 900px and back", async ({ page }) => {
  await page.setViewportSize(wide);
  await page.goto("/rail-frame.html?home=chats");
  await page.locator("[data-chats-list]").getByRole("button", { name: "Digest" }).click();
  const opened = page.locator("[data-chats-pane] h1");
  await expect(opened).toHaveText("Digest");
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(page.getByRole("button", { name: "Back to Home" })).toBeVisible();
  await expect(opened).toHaveText("Digest");
  await page.setViewportSize(wide);
  await expect(page.locator('[data-place-list="home"] [data-chats-list]')).toBeVisible();
  await expect(opened).toHaveText("Digest");
});

test("on Home a list with more chats than fit scrolls inside the window's list column", async ({
  page,
}) => {
  await page.setViewportSize(wide);
  await page.goto("/rail-frame.html?home=chats&chats=many");
  const column = page.locator('[data-place-list="home"]');
  const last = column.getByRole("button", { name: "Chat 60", exact: true });
  await expect(last).toBeAttached();
  const sizes = await column.locator("[data-place-list-scroll]").evaluate((element) => ({
    content: element.scrollHeight,
    shown: element.clientHeight,
  }));
  expect(sizes.content).toBeGreaterThan(sizes.shown);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  const columnBox = await box(column);
  const lastBox = await box(last);
  expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(columnBox.y + columnBox.height);
  // The window itself never scrolls for a long list.
  expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(0);
});
