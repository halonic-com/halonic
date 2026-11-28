import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * Where an agent's card of several questions keeps Submit and its failure line (HAL-21255,
 * `inbox.card-bar-reach`). The unit tests run in jsdom, which lays nothing out, so this is where a
 * Submit cut off at the card's or the window's edge shows: the click test's item verdicts card,
 * whose answer fails to send, measured in a real browser.
 */

type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** Opens the page, picks a verdict on both posts and presses Submit, which fails to send. */
async function failedVerdictsCard(page: Page): Promise<Locator> {
  await page.goto("/card-bar-reach.html");
  const card = page.getByRole("region", { name: "Review the Acme launch posts" });
  await expect(card).toBeVisible();
  for (const post of ["Teaser post", "Recap post"]) {
    await card.getByRole("group", { name: post }).getByRole("radio", { name: "Reject" }).check();
  }
  await card.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(failureLine(card)).toBeVisible();
  return card;
}

function failureLine(card: Locator): Locator {
  return card.getByRole("alert").filter({ hasText: "Couldn't record your decision." });
}

/** The element's box, after checking it's shown. */
async function boxOf(locator: Locator, name: string): Promise<Box> {
  const box = await locator.boundingBox();
  expect(box, `${name} is shown`).not.toBeNull();
  if (box === null) throw new Error(`${name} has no box`);
  return box;
}

/** Checks `inner` lies wholly inside `outer`, edge to edge. */
function expectInside(inner: Box, outer: Box, what: string): void {
  expect(inner.y, `${what}: top`).toBeGreaterThanOrEqual(outer.y);
  expect(inner.y + inner.height, `${what}: bottom`).toBeLessThanOrEqual(outer.y + outer.height);
  expect(inner.x, `${what}: left`).toBeGreaterThanOrEqual(outer.x);
  expect(inner.x + inner.width, `${what}: right`).toBeLessThanOrEqual(outer.x + outer.width);
}

/** Checks the failure line sits directly above Submit, with no question between them. */
async function expectLineAboveSubmit(card: Locator): Promise<void> {
  const line = await boxOf(failureLine(card), "the failure line");
  const submit = await boxOf(card.getByRole("button", { name: "Submit", exact: true }), "Submit");
  expect(line.y + line.height, "the line ends above Submit").toBeLessThanOrEqual(submit.y);
  expect(submit.y - (line.y + line.height), "the line is right above Submit").toBeLessThan(32);
  for (const question of await card.locator("fieldset").all()) {
    const box = await boxOf(question, "a question");
    const between = box.y < submit.y && box.y + box.height > line.y + line.height;
    expect(between, "no question sits between the line and Submit").toBe(false);
  }
}

test.describe("800 by 600", () => {
  test.use({ viewport: { width: 800, height: 600 } });

  test("Submit and the failure line stay in the card and the window, the questions at either end", async ({
    page,
  }) => {
    const card = await failedVerdictsCard(page);
    const body = card.locator(".overflow-y-auto");
    await expect(body, "the card has one scroll area").toHaveCount(1);
    const window: Box = { x: 0, y: 0, width: 800, height: 600 };
    for (const end of ["top", "bottom"] as const) {
      await body.evaluate((element, to) => {
        element.scrollTop = to === "top" ? 0 : element.scrollHeight;
      }, end);
      const cardBox = await boxOf(card, "the card");
      for (const [name, part] of [
        ["Submit", card.getByRole("button", { name: "Submit", exact: true })],
        ["the failure line", failureLine(card)],
      ] as const) {
        const box = await boxOf(part, name);
        expectInside(box, cardBox, `${name}, questions at the ${end}, in the card`);
        expectInside(box, window, `${name}, questions at the ${end}, in the window`);
      }
    }
    await expectLineAboveSubmit(card);
  });
});

// A short window (at most 576px): the item pane scrolls the whole card, and the line stays above Submit.
test.describe("800 by 500", () => {
  test.use({ viewport: { width: 800, height: 500 } });

  test("the failure line sits directly above Submit", async ({ page }) => {
    const card = await failedVerdictsCard(page);
    await card.getByRole("button", { name: "Submit", exact: true }).scrollIntoViewIfNeeded();
    await expectLineAboveSubmit(card);
    const window: Box = { x: 0, y: 0, width: 800, height: 500 };
    expectInside(
      await boxOf(failureLine(card), "the failure line"),
      window,
      "the line, in the window",
    );
  });
});

/** Opens the page on the card whose stepper Halonic can't run, for 17 reasons. */
async function cannotRunCard(page: Page): Promise<Locator> {
  await page.goto("/card-bar-reach.html?card=cannot-run");
  const card = page.getByRole("region", { name: "Set up the Acme release" });
  await expect(card).toBeVisible();
  return card;
}

test.describe("800 by 600, 17 reasons Halonic can't run the stepper", () => {
  test.use({ viewport: { width: 800, height: 600 } });

  test("Decline stays in the card and the window, the reasons in the one scroll area", async ({
    page,
  }) => {
    const card = await cannotRunCard(page);
    const body = card.locator(".overflow-y-auto");
    await expect(body, "the card has one scroll area").toHaveCount(1);
    await expect(body.getByText("Halonic can't run this card's stepper:")).toBeVisible();
    await expect(body.getByRole("listitem")).toHaveCount(17);
    const window: Box = { x: 0, y: 0, width: 800, height: 600 };
    const decline = card.getByRole("button", { name: "Decline" });
    for (const end of ["top", "bottom"] as const) {
      await body.evaluate((element, to) => {
        element.scrollTop = to === "top" ? 0 : element.scrollHeight;
      }, end);
      const box = await boxOf(decline, "Decline");
      expectInside(
        box,
        await boxOf(card, "the card"),
        `Decline, reasons at the ${end}, in the card`,
      );
      expectInside(box, window, `Decline, reasons at the ${end}, in the window`);
    }
  });
});

// A short window (at most 576px): the item pane scrolls the whole card, so Decline is reached there.
test.describe("800 by 500, 17 reasons Halonic can't run the stepper", () => {
  test.use({ viewport: { width: 800, height: 500 } });

  test("nothing in the card scrolls on its own and Decline scrolls into the window", async ({
    page,
  }) => {
    const card = await cannotRunCard(page);
    for (const area of await card.locator(".overflow-y-auto").all()) {
      expect(await area.evaluate((element) => getComputedStyle(element).overflowY)).toBe("visible");
    }
    const decline = card.getByRole("button", { name: "Decline" });
    await decline.scrollIntoViewIfNeeded();
    const window: Box = { x: 0, y: 0, width: 800, height: 500 };
    expectInside(await boxOf(decline, "Decline"), window, "Decline, in the window");
  });
});
