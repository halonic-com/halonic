import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { fakeStudio } from "../fake-studio.test-helper.ts";
import { tableRowsLookOf, tableRowsOutcome } from "./runs-table-look.ts";

const table = "//*[@data-part='runs-table']";

/** The outcome of the table checks on the page script's `answer`. */
async function outcomeOf(answer: unknown) {
  const studio = fakeStudio("Runs");
  studio.scriptAnswers.push(answer);
  const outcome = await tableRowsOutcome(studio.context, table);
  expect(studio.scripts).toEqual([[table]]);
  return outcome;
}

const flat = { sides: { left: "0px", right: "0px" }, parting: "1px" } as const;

verifies("studio-click-test.run-canvas-failed", () => {
  describe("the runs table's rows", () => {
    it("passes flat rows with a 1px line between two runs of one day", async () => {
      await expect(outcomeOf(flat)).resolves.toEqual({ passed: true });
    });

    it("passes flat rows when no day has two runs, with a note that no line was read", async () => {
      await expect(outcomeOf({ ...flat, parting: null })).resolves.toEqual({
        passed: true,
        note: "No day lists two runs, so the line between two runs wasn't read.",
      });
    });

    it.each([
      ["a day's rows in a box", { sides: { left: "1px", right: "1px" } }, "ROWS_BOXED"],
      ["a box's right side only", { sides: { left: "0px", right: "1px" } }, "ROWS_BOXED"],
      ["a box's left side only", { sides: { left: "1px", right: "0px" } }, "ROWS_BOXED"],
      ["no line between two runs of one day", { parting: "0px" }, "NO_ROW_LINE"],
      ["a table with no row", { sides: null }, "TABLE_ROWS_UNREAD"],
    ])("fails %s", async (_case, change, code) => {
      await expect(outcomeOf({ ...flat, ...change })).resolves.toMatchObject({
        passed: false,
        code,
      });
    });

    it("fails as TABLE_ROWS_UNREAD when the page script gives no table", async () => {
      await expect(outcomeOf(null)).resolves.toMatchObject({
        passed: false,
        code: "TABLE_ROWS_UNREAD",
      });
      expect(tableRowsLookOf({ sides: null, parting: 1 })).toBeUndefined();
    });
  });
});
