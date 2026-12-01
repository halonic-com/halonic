import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { newRequestText } from "../place-words.ts";
import { clickTestSteps } from "../steps.ts";
import type { WindowSize } from "../webdriver.ts";
import { screenText } from "../words.ts";
import {
  homeNeedsYou,
  inboxBusy,
  inboxList,
  inboxRows,
  needsYouRows,
  seeAll,
} from "./home-needs-you.ts";
import { listColumnParts } from "./inbox-list-column.ts";
import { requestParts } from "./wait-card.ts";

/** What differs from a healthy Home: the tests below each break one part. */
interface HomeOptions {
  /** Pressing "See all" opens the Inbox's list; false when it does nothing. */
  readonly opensInbox?: boolean;
  /** Where the Inbox's list shows: the list column, or the page (a narrow window). */
  readonly listAt?: "column" | "page";
  /** Home has a button on the rail. */
  readonly hasHome?: boolean;
  /** Home says "See all N in Inbox"; false for a list that shows every item. */
  readonly seeAllShows?: boolean;
  /** "See all" is on the page, but its button can't be pressed. */
  readonly seeAllPressable?: boolean;
  /** The Inbox has a New request button. */
  readonly hasNewRequest?: boolean;
  /** Sends that start a run; the others are ignored, as the form does while a request starts. */
  readonly startsRuns?: number;
  /** "See all" stays on screen after it is pressed. */
  readonly seeAllStays?: boolean;
  /** Rows the Inbox's list column holds before the step's first Send. */
  readonly listedBefore?: number;
  /** The Inbox's list draws at the first sleep after its click, busy until the second. */
  readonly drawsLate?: boolean;
}

/** Home with `waiting` items waiting and `rows` rows drawn. */
function homeWith(
  waiting: number,
  rows: number,
  options: HomeOptions = {},
): FakeStudio & { readonly sendSizes: (WindowSize | undefined)[] } {
  const { opensInbox = true, listAt = "column", hasHome = true } = options;
  const { seeAllShows = true, seeAllPressable = true, hasNewRequest = true } = options;
  const studio = Object.assign(fakeStudio("Acme Home"), {
    sendSizes: [] as (WindowSize | undefined)[],
  });
  const say = (text: string) => {
    const main = studio.windows.get("main");
    if (main !== undefined) main.text = text;
  };
  studio.cards = new Map();
  // The Inbox's column and its rows exist only once the Inbox is open, as in the app.
  const listedBefore = options.listedBefore ?? 0;
  const drawList = () => {
    studio.elements.set(listColumnParts.list, 1);
    if (listedBefore > 0) studio.elements.set(inboxRows, listedBefore);
  };
  let sleeps = 0;
  let inboxOpened = false;
  button(studio, "main", screenText.inbox.text, () => {
    if (options.drawsLate !== true) drawList();
    else inboxOpened = true;
  });
  const lateContext = studio.context as { sleep: (ms: number) => Promise<void> };
  lateContext.sleep = async () => {
    if (!inboxOpened || options.drawsLate !== true) return;
    sleeps += 1;
    if (sleeps === 1) {
      // The list shows busy first, with one row a count would take for the whole list.
      studio.elements.set(listColumnParts.list, 1);
      studio.elements.set(inboxBusy, 1);
      studio.elements.set(inboxRows, 1);
    } else if (sleeps === 2) {
      studio.elements.delete(inboxBusy);
      drawList();
    }
  };
  if (hasNewRequest) button(studio, "main", newRequestText.text);
  button(studio, "main", requestParts.messageBox);
  let started = 0;
  button(studio, "main", requestParts.send, () => {
    started += 1;
    studio.sendSizes.push(studio.resizes.at(-1));
    if (started <= (options.startsRuns ?? 4))
      studio.elements.set(inboxRows, listedBefore + started);
  });
  studio.elements.set(needsYouRows, rows);
  if (hasHome) {
    button(studio, "main", "Home", () => {
      say(seeAllShows ? `Needs you, ${waiting} waiting See all ${waiting} in Inbox` : "Needs you");
    });
  }
  if (seeAllPressable) {
    button(studio, "main", "See all ", () => {
      say(options.seeAllStays === true ? `See all ${waiting} in Inbox` : "Inbox");
      if (options.seeAllStays === true) studio.elements.set(seeAll, 1);
      if (!opensInbox) return;
      // The fake answers by exact XPath: the step waits on both places at once, the page's too.
      const where = listAt === "column" ? listColumnParts.list : listColumnParts.inPage;
      studio.elements.set(where, 1);
      studio.elements.set(inboxList, 1);
    });
  }
  return studio;
}

verifies("studio-click-test.home-needs-you-step", () => {
  it("passes three rows and See all 4 in Inbox that opens the Inbox", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 3).context)).resolves.toEqual({ passed: true });
  });

  it("fails as NEEDS_YOU_ROWS when four rows show", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 4).context)).resolves.toMatchObject({
      passed: false,
      code: "NEEDS_YOU_ROWS",
    });
  });

  it("fails as FEW_WAITING when fewer than four wait", async () => {
    await expect(homeNeedsYou.run(homeWith(3, 3).context)).resolves.toMatchObject({
      passed: false,
      code: "FEW_WAITING",
    });
  });

  it("fails as SEE_ALL_NO_INBOX when See all doesn't open the Inbox", async () => {
    await expect(
      homeNeedsYou.run(homeWith(5, 3, { opensInbox: false }).context),
    ).resolves.toMatchObject({
      passed: false,
      code: "SEE_ALL_NO_INBOX",
    });
  });

  it("passes when the Inbox's list shows in the page, as in a window too narrow for a column", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 3, { listAt: "page" }).context)).resolves.toEqual({
      passed: true,
    });
  });

  it("fails as NEEDS_YOU_ROWS when fewer than three rows show", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 2).context)).resolves.toMatchObject({
      passed: false,
      code: "NEEDS_YOU_ROWS",
    });
  });

  it("fails as NO_NEEDS_YOU when the rail has no Home", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 3, { hasHome: false }).context),
    ).resolves.toMatchObject({
      passed: false,
      code: "NO_NEEDS_YOU",
    });
  });

  it("fails as NO_NEEDS_YOU when Home shows no rows and no See all", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 0, { seeAllShows: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_NEEDS_YOU" });
  });

  it("fails as NO_SEE_ALL when rows show but no See all N in Inbox does", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 4, { seeAllShows: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_SEE_ALL" });
  });

  it("fails as NO_SEE_ALL when See all shows in the text but can't be pressed", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 3, { seeAllPressable: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_SEE_ALL" });
  });

  it("starts four runs from the Inbox's New request, as the wait card does", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.typed).toHaveLength(4);
  });

  it("fails as REQUEST_NOT_STARTED when a Send is ignored", async () => {
    const studio = homeWith(4, 3, { startsRuns: 2 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "REQUEST_NOT_STARTED",
    });
    expect(studio.typed).toHaveLength(3);
  });

  it("counts starts from the rows already listed: a first Send that starts nothing fails on request 1", async () => {
    const studio = homeWith(4, 3, { listedBefore: 2, startsRuns: 0 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "REQUEST_NOT_STARTED",
      note: expect.stringContaining("Request 1 "),
    });
    expect(studio.typed).toHaveLength(1);
  });

  it("starts its runs in the wide window and gives the size back", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("sends each request in the 1280 x 800 window", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.sendSizes).toEqual(Array(4).fill({ width: 1280, height: 800 }));
  });

  it("counts the Inbox's rows only once its list has drawn and loaded", async () => {
    // A count taken early reads 0 or 1 rather than 2, so the first Send that starts nothing would pass.
    const studio = homeWith(4, 3, { listedBefore: 2, drawsLate: true, startsRuns: 0 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "REQUEST_NOT_STARTED",
      note: expect.stringContaining("Request 1 "),
    });
  });

  it("fails as SEE_ALL_NO_INBOX when See all doesn't open the Inbox", async () => {
    await expect(
      homeNeedsYou.run(homeWith(5, 3, { opensInbox: false }).context),
    ).resolves.toMatchObject({
      passed: false,
      code: "SEE_ALL_NO_INBOX",
    });
  });

  it("passes when the Inbox's list shows in the page, as in a window too narrow for a column", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 3, { listAt: "page" }).context)).resolves.toEqual({
      passed: true,
    });
  });

  it("fails as NEEDS_YOU_ROWS when fewer than three rows show", async () => {
    await expect(homeNeedsYou.run(homeWith(4, 2).context)).resolves.toMatchObject({
      passed: false,
      code: "NEEDS_YOU_ROWS",
    });
  });

  it("fails as NO_NEEDS_YOU when the rail has no Home", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 3, { hasHome: false }).context),
    ).resolves.toMatchObject({
      passed: false,
      code: "NO_NEEDS_YOU",
    });
  });

  it("fails as NO_NEEDS_YOU when Home shows no rows and no See all", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 0, { seeAllShows: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_NEEDS_YOU" });
  });

  it("fails as NO_SEE_ALL when rows show but no See all N in Inbox does", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 4, { seeAllShows: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_SEE_ALL" });
  });

  it("fails as NO_SEE_ALL when See all shows in the text but can't be pressed", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 3, { seeAllPressable: false }).context),
    ).resolves.toMatchObject({ passed: false, code: "NO_SEE_ALL" });
  });

  it("starts four runs from the Inbox's New request, as the wait card does", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.typed).toHaveLength(4);
  });

  it("fails as REQUEST_NOT_STARTED when a Send is ignored", async () => {
    const studio = homeWith(4, 3, { startsRuns: 2 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "REQUEST_NOT_STARTED",
    });
    expect(studio.typed).toHaveLength(3);
  });

  it("counts starts from the rows already listed: a first Send that starts nothing fails on request 1", async () => {
    const studio = homeWith(4, 3, { listedBefore: 2, startsRuns: 0 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "REQUEST_NOT_STARTED",
      note: expect.stringContaining("Request 1 "),
    });
    expect(studio.typed).toHaveLength(1);
  });

  it("starts its runs in the wide window and gives the size back", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      { width: 800, height: 600 },
    ]);
  });

  it("sends each request in the 1280 x 800 window", async () => {
    const studio = homeWith(4, 3);
    await homeNeedsYou.run(studio.context);

    expect(studio.sendSizes).toEqual(Array(4).fill({ width: 1280, height: 800 }));
  });

  it("counts the Inbox's rows only once its list has drawn and loaded", async () => {
    const studio = homeWith(4, 3, { listedBefore: 2, drawsLate: true, startsRuns: 4 });

    await expect(homeNeedsYou.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.elements.get(inboxRows)).toBe(6);
  });

  it("fails as SEE_ALL_NO_INBOX when See all stays on screen after the press", async () => {
    await expect(
      homeNeedsYou.run(homeWith(4, 3, { seeAllStays: true }).context),
    ).resolves.toMatchObject({ passed: false, code: "SEE_ALL_NO_INBOX" });
  });

  it("pins the Inbox list's two places in one XPath", () => {
    expect(inboxList).toBe(`${listColumnParts.list} | ${listColumnParts.inPage}`);
  });

  it("fails as NO_REQUEST_FORM when the Inbox has no New request", async () => {
    const studio = homeWith(4, 3, { hasNewRequest: false });

    await expect(homeNeedsYou.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_REQUEST_FORM",
    });
  });

  it("scopes its XPaths to the shown tab's page", () => {
    expect(needsYouRows).toContain("@data-tab-page and not(@hidden)");
    expect(seeAll).toContain("@data-tab-page and not(@hidden)");
  });

  it("runs after Runs filters, which read the wait card's run, and needs no Paperclip", () => {
    const ids = clickTestSteps.map((step) => step.id);

    expect(ids.indexOf("home-needs-you")).toBe(ids.indexOf("runs-filters") + 1);
    expect(homeNeedsYou.needs ?? []).toEqual([]);
    expect(homeNeedsYou.requirements).toEqual(["inbox.home"]);
  });
});
