import { expect, type Page, test } from "@playwright/test";

/**
 * The outline `kit.list` gives a picked row and the open (`current`) row with more contrast and
 * in forced colours, painted by a real browser (HAL-22197). A cell that is positioned, the
 * selected bar's or a flush row's line's, used to cover it: a flush List's open row then had no
 * mark at all in forced colours. jsdom paints nothing, so its unit test can only read class names.
 *
 * The outline tests read a screenshot's pixels along the four edges of both rows, in every look,
 * and count the ones in the outline's colour. The 14px at each end of an edge are left out: a
 * rounded row's outline curves there. With more contrast the cells draw the outline, under the
 * picked row's accent bar, so at the start edge the bar's colour counts too.
 *
 * Windows high contrast reaches Studio through WebView2, which is Chromium; WebKit has no such
 * mode, so playwright.config.ts leaves the "in forced colours" tests out of its WebKit run. There
 * the row's cells sit under the row's own outline, so those tests also check that a cell still
 * takes a click, that a plain row's hover action still shows over its row, and that the cell
 * with keyboard focus comes back over the outline, its focus ring whole.
 */

const looks = ["bordered", "flush", "flush-rounded", "plain"] as const;
const marked = ["sorter", "writer"] as const;

/** How many of an edge's pixels were read, and how many have the outline's colour. */
interface EdgeCount {
  readonly edge: string;
  readonly inColour: number;
  readonly of: number;
}

/** Opens the page with one cell per row, or with a checkbox and a More cell too. */
async function openLists(page: Page, cells: "one" | "all") {
  await page.setViewportSize({ width: 700, height: 1000 });
  await page.goto(`/list-row-outline.html?cells=${cells}`);
  await expect(page.getByRole("grid", { name: "Agents, plain" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Counts, for one row, the pixels of each edge that have the row's outline colour. The page
 * decodes the screenshot itself, on a canvas, so the test needs no image library.
 */
async function outlinePixels(page: Page, look: string, id: string): Promise<EdgeCount[]> {
  const screenshot = (await page.screenshot({ scale: "css" })).toString("base64");
  return page.evaluate(
    async ({ picture, lookName, rowId }) => {
      const row = document.querySelector(
        `section[data-look="${lookName}"] tr[data-row-id="${rowId}"]`,
      );
      if (row === null) throw new Error(`no ${rowId} row in the ${lookName} List`);
      const blob = await (await fetch(`data:image/png;base64,${picture}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context === null) throw new Error("the page has no 2d canvas");
      context.drawImage(bitmap, 0, 0);
      const pixel = (x: number, y: number) =>
        Array.from(context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3));

      // The outline's colour as the canvas draws it, so a token in any colour space compares.
      const swatch = document.createElement("canvas").getContext("2d");
      if (swatch === null) throw new Error("the page has no 2d canvas");
      const drawn = (colour: string) => {
        swatch.clearRect(0, 0, 1, 1);
        swatch.fillStyle = colour;
        swatch.fillRect(0, 0, 1, 1);
        return Array.from(swatch.getImageData(0, 0, 1, 1).data.slice(0, 3));
      };
      const outline = drawn(getComputedStyle(row).outlineColor);
      // The picked row's accent bar, which stands on the start edge.
      const firstCell = row.querySelector("td");
      const barStyle = firstCell === null ? undefined : getComputedStyle(firstCell, "::after");
      const hasBar = barStyle !== undefined && barStyle.content !== "none";
      const bar = hasBar ? drawn(barStyle.backgroundColor) : outline;
      const has = (x: number, y: number, colours: number[][]) =>
        colours.some((colour) =>
          pixel(x, y).every((channel, index) => Math.abs(channel - (colour[index] ?? 0)) <= 3),
        );

      const box = row.getBoundingClientRect();
      const corner = 14;
      const across: number[] = [];
      for (let x = box.left + corner; x < box.right - corner; x += 1) across.push(x);
      const down: number[] = [];
      for (let y = box.top + corner; y < box.bottom - corner; y += 1) down.push(y);
      const count = (edge: string, points: number[][], colours: number[][]) => ({
        edge,
        inColour: points.filter(([x, y]) => has(x ?? 0, y ?? 0, colours)).length,
        of: points.length,
      });
      const top = across.map((x) => [x, box.top]);
      const bottom = across.map((x) => [x, box.bottom - 1]);
      const left = down.map((y) => [box.left, y]);
      const right = down.map((y) => [box.right - 1, y]);
      return [
        count("top", top, [outline]),
        count("bottom", bottom, [outline]),
        count("left", left, [outline, bar]),
        count("right", right, [outline]),
      ];
    },
    { picture: screenshot, lookName: look, rowId: id },
  );
}

/** Every look's picked and open row has its outline along all four edges. */
async function expectWholeOutlines(page: Page) {
  for (const look of looks) {
    for (const id of marked) {
      for (const { edge, inColour, of } of await outlinePixels(page, look, id)) {
        expect(of, `${look} ${id}: the ${edge} edge was read`).toBeGreaterThan(20);
        // One pixel of slack per end, where a neighbour's line meets the edge.
        expect(inColour, `${look} ${id}: the ${edge} edge of the outline`).toBeGreaterThanOrEqual(
          of - 2,
        );
      }
    }
  }
}

for (const cells of ["one", "all"] as const) {
  test.describe(`with more contrast, rows of ${cells === "one" ? "one cell" : "three cells"}`, () => {
    test.use({ contrast: "more" });

    test("the picked and the open row show a whole outline in every look", async ({ page }) => {
      await openLists(page, cells);
      await expectWholeOutlines(page);
    });
  });
}

test("without more contrast or forced colours no row has an outline", async ({ page }) => {
  await openLists(page, "all");
  const outlines = await page.locator("tr[data-row-id]").evaluateAll((rows) =>
    rows.map((row) => {
      const cells = Array.from(row.querySelectorAll(":scope > td"));
      return {
        row: getComputedStyle(row).outlineStyle,
        cells: cells.map((cell) => getComputedStyle(cell).boxShadow),
      };
    }),
  );

  expect(outlines).toHaveLength(12);
  for (const outline of outlines) {
    expect(outline.row).toBe("none");
    expect(new Set(outline.cells)).toEqual(new Set(["none"]));
  }
});

test.describe("in forced colours", () => {
  test.use({ forcedColors: "active" });

  for (const cells of ["one", "all"] as const) {
    test(`the picked and the open row show a whole outline in every look, rows of ${cells === "one" ? "one cell" : "three cells"}`, async ({
      page,
    }) => {
      await openLists(page, cells);
      expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
      await expectWholeOutlines(page);
    });
  }

  test("a row with the outline still takes the pointer on its cells", async ({ page }) => {
    await openLists(page, "one");
    const flush = page.getByRole("grid", { name: "Agents, flush", exact: true });
    const sorter = flush.getByRole("row", { name: /Sorter/ });
    await expect(sorter).toHaveAttribute("aria-selected", "true");

    // The cells sit under their row's outline, and are still what a click lands on.
    await sorter.getByRole("gridcell").first().click();
    await expect(sorter).toHaveAttribute("aria-selected", "false");
  });

  test("a plain row's hover action still shows over its outlined row", async ({ page }) => {
    await openLists(page, "one");
    const plain = page.getByRole("grid", { name: "Agents, plain", exact: true });
    const writer = plain.getByRole("row", { name: /Writer/ });

    // The action's own cell stays over the main cell's fill; a click that lands on the fill fails.
    await writer.hover();
    await writer.getByRole("button", { name: "Mark as unread: Writer" }).click();
    await expect(page.locator("[data-marked]")).toHaveText("Marked as unread: Writer");
  });

  test("the cell with keyboard focus is over its row's outline", async ({ page }) => {
    await openLists(page, "one");
    const flush = page.getByRole("grid", { name: "Agents, flush", exact: true });
    const cell = flush
      .getByRole("row", { name: /Sorter/ })
      .getByRole("gridcell")
      .first();
    const layer = () => cell.evaluate((element) => getComputedStyle(element).zIndex);

    expect(await layer()).toBe("-1");
    // Tab into the bordered List, then into the flush one: its first row, Sorter, has the focus.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(cell).toBeFocused();
    expect(await layer()).toBe("0");
  });
});
