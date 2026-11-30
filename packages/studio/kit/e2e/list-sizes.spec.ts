import { expect, type Page, test } from "@playwright/test";

/**
 * Three sizes of the List's parts, laid out by a real Chromium and WebKit; jsdom has no layout, so
 * their unit tests can only read class names (HAL-21426, from the review of #7009).
 *
 * - A `plain` List's row without an avatar, with an icon or with nothing before its title, is at
 *   least 56px high with 6px above and below: a 24px title over a 20px meta line fills it exactly,
 *   and a row with a title alone is 56px too (`kit.plain-row-size`).
 * - Its loading rows have the same height and padding, so nothing moves when the rows arrive.
 * - `ListHeading`'s `end` layout keeps its chip at the end of the name's line while the chip fits
 *   beside 60% of the line, and moves it under the name, at the start, when it doesn't; the name
 *   wraps rather than being cut (`kit.list-heading`).
 *
 * The two browsers don't draw the same words equally wide, so the heading test measures the chip
 * first and works out from it the width at which the chip stops fitting, then makes the heading's
 * column 3px wider and 3px narrower than that.
 */

/** The kit's font, as theme-font.css names it. */
const inter = '1em "Inter Variable"';

/** The page's two Lists and the loading List that stands for each. */
const lists = [
  { rows: "icon", loading: "loading-icon", before: "an icon" },
  { rows: "bare", loading: "loading-bare", before: "nothing" },
] as const;

/**
 * Opens the page and waits for its Lists, drawn in Inter: `font-display: swap` draws the fallback
 * font first, and a chip measured in it has another width.
 */
async function openLists(page: Page) {
  await page.setViewportSize({ width: 700, height: 1100 });
  await page.goto("/list-sizes.html");
  await expect(page.getByRole("grid", { name: "History, with icons" })).toBeVisible();
  const drawnInInter = await page.evaluate(async (font) => {
    await document.fonts.load(font);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return document.fonts.check(font);
  }, inter);
  expect(drawnInInter, "the page draws its Lists in Inter").toBe(true);
}

/**
 * Each row of one List: the height of the row and of the inside of its cell, the room above and
 * below the row's text, and the text's own height.
 */
async function rowSizes(page: Page, list: string) {
  return page
    .locator(`section[data-case="${list}"] [role="gridcell"] > div`)
    .evaluateAll((insides) =>
      insides.map((inside) => {
        const row = inside.closest("tr");
        const text = inside.querySelector(":scope > div");
        if (row === null || text === null) throw new Error("the row has no text column");
        const style = getComputedStyle(inside);
        const box = inside.getBoundingClientRect();
        const textBox = text.getBoundingClientRect();
        return {
          row: row.getBoundingClientRect().height,
          inside: box.height,
          padding: [style.paddingTop, style.paddingBottom],
          aboveText: textBox.top - box.top,
          belowText: box.bottom - textBox.bottom,
          text: textBox.height,
        };
      }),
    );
}

/** Each loading row of one List: its height and its padding above and below. */
async function loadingRowSizes(page: Page, list: string) {
  const rows = page.locator(`section[data-case="${list}"] [aria-hidden="true"] > div`);
  // The loading rows show after 300ms.
  await expect(rows).toHaveCount(3);
  return rows.evaluateAll((found) =>
    found.map((row) => {
      const style = getComputedStyle(row);
      return {
        height: row.getBoundingClientRect().height,
        padding: [style.paddingTop, style.paddingBottom],
      };
    }),
  );
}

/**
 * The heading in a column of some width: where its line starts and ends inside its padding, and
 * where it draws its name and its chip. Without a width the column keeps the page's own.
 */
async function heading(page: Page, columnWidth?: number) {
  return page.locator('section[data-case="heading"]').evaluate((section, width) => {
    if (!(section instanceof HTMLElement)) throw new Error("the heading's column isn't HTML");
    if (width !== null) section.style.width = `${width}px`;
    const line = section.firstElementChild;
    const name = line?.firstElementChild;
    const chip = line?.lastElementChild;
    if (!line || !name || !chip || name === chip) {
      throw new Error("the heading has no name and chip");
    }
    const style = getComputedStyle(line);
    const nameStyle = getComputedStyle(name);
    const box = line.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    const sides = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
    return {
      left: box.left + Number.parseFloat(style.paddingLeft),
      right: box.right - Number.parseFloat(style.paddingRight),
      sides,
      gap: Number.parseFloat(style.columnGap),
      lineHeight: Number.parseFloat(nameStyle.lineHeight),
      // Both widths are whole pixels, so one pixel of rounding isn't a cut name.
      nameIsCut: nameStyle.textOverflow !== "clip" || name.scrollWidth > name.clientWidth + 1,
      name: { left: nameBox.left, right: nameBox.right, top: nameBox.top, bottom: nameBox.bottom },
      chip: { left: chipBox.left, right: chipBox.right, top: chipBox.top, bottom: chipBox.bottom },
    };
  }, columnWidth ?? null);
}

type Heading = Awaited<ReturnType<typeof heading>>;

/** How many lines the heading's name takes. */
function nameLines(found: Heading): number {
  return Math.round((found.name.bottom - found.name.top) / found.lineHeight);
}

/** The chip at the end of the line, beside the name's first line, the name filling the rest. */
function expectChipAtTheEnd(found: Heading) {
  expect(found.chip.right).toBeCloseTo(found.right, 0);
  expect(found.name.left).toBeCloseTo(found.left, 0);
  expect(found.chip.left - found.name.right).toBeCloseTo(found.gap, 0);
  // On the name's first line: the two share a baseline, so the chip's box crosses that line.
  expect(found.chip.top).toBeLessThan(found.name.top + found.lineHeight);
  expect(found.chip.bottom).toBeGreaterThan(found.name.top);
  expect(found.nameIsCut).toBe(false);
}

/** The name on the whole line, and the chip on its own line under it, at the start, 4px below. */
function expectChipUnderTheName(found: Heading) {
  expect(found.name.left).toBeCloseTo(found.left, 0);
  expect(found.name.right).toBeCloseTo(found.right, 0);
  expect(found.chip.left).toBeCloseTo(found.left, 0);
  expect(found.chip.top - found.name.bottom).toBeCloseTo(4, 0);
  expect(found.nameIsCut).toBe(false);
}

for (const { rows, before } of lists) {
  test(`a plain row with ${before} before its title is 56px high, 6px above and below`, async ({
    page,
  }) => {
    await openLists(page);
    const [first, second, titleOnly, ...more] = await rowSizes(page, rows);
    if (!first || !second || !titleOnly) throw new Error(`the ${rows} List has fewer than 3 rows`);
    expect(more).toHaveLength(0);

    for (const row of [first, second, titleOnly]) {
      expect(row.inside).toBeCloseTo(56, 1);
      expect(row.row).toBeCloseTo(56, 1);
      expect(row.padding).toEqual(["6px", "6px"]);
    }
    // A 24px title over a 20px meta line fills the row: the 6px is all the room there is.
    for (const row of [first, second]) {
      expect(row.text).toBeCloseTo(44, 1);
      expect(row.aboveText).toBeCloseTo(6, 1);
      expect(row.belowText).toBeCloseTo(6, 1);
    }
    // A title alone keeps the 56px row, in its middle.
    expect(titleOnly.text).toBeCloseTo(24, 1);
    expect(titleOnly.aboveText).toBeCloseTo(16, 1);
    expect(titleOnly.belowText).toBeCloseTo(16, 1);
  });
}

for (const { rows, loading, before } of lists) {
  test(`a plain List with ${before} before its titles loads in rows of the same 56px`, async ({
    page,
  }) => {
    await openLists(page);
    const loadingRows = await loadingRowSizes(page, loading);
    const real = await rowSizes(page, rows);

    for (const row of loadingRows) {
      expect(row.height).toBeCloseTo(56, 1);
      expect(row.padding).toEqual(["6px", "6px"]);
    }
    expect(real).toHaveLength(loadingRows.length);
    for (const [index, row] of loadingRows.entries()) {
      expect(row.height).toBeCloseTo(real[index]?.inside ?? 0, 1);
    }
  });
}

test("a heading keeps its chip at the end of the name's line in a wide column", async ({
  page,
}) => {
  await openLists(page);
  const found = await heading(page);
  expect(nameLines(found)).toBe(1);
  expectChipAtTheEnd(found);
});

test("a heading's chip moves under the name when it doesn't fit beside 60% of the line", async ({
  page,
}) => {
  await openLists(page);
  const wide = await heading(page);
  // The name keeps 60% of the line, so the chip and the gap before it have the other 40%.
  const smallestLine = (wide.chip.right - wide.chip.left + wide.gap) / 0.4;
  const smallestColumn = smallestLine + wide.sides;

  const fits = await heading(page, smallestColumn + 3);
  expectChipAtTheEnd(fits);
  // Beside the chip the name still has its 60% of the line, give or take a rounded pixel.
  expect(fits.name.right - fits.name.left).toBeGreaterThanOrEqual(
    (fits.right - fits.left) * 0.6 - 0.5,
  );

  expectChipUnderTheName(await heading(page, smallestColumn - 3));
});

test("a heading's name wraps in a narrow column, and is never cut", async ({ page }) => {
  await openLists(page);
  // A 120px line: too short for the chip beside the name, and for the name on one line.
  const found = await heading(page, 120 + (await heading(page)).sides);
  expect(nameLines(found)).toBeGreaterThan(1);
  expectChipUnderTheName(found);
});
