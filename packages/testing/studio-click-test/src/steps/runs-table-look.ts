import type { StepContext, StepOutcome } from "../runner.ts";

/** What the page script reads of the runs table's rows. */
export interface TableRowsLook {
  /** The first row's first cell's left border and its last cell's right border. */
  readonly sides: { readonly left: string; readonly right: string } | null;
  /**
   * The line over the second of two runs on one day: the widest top border of its cells'
   * `::before`, where the flush rows draw it; null when no day has two runs.
   */
  readonly parting: string | null;
}

/**
 * Reads the runs table in the content pane at `table`, and passes when its rows lie flat on the
 * pane, as `runs.runs-table-rows` says. A table where no day has two runs has no line to read, and
 * the passing outcome's note says so.
 */
export async function tableRowsOutcome(context: StepContext, table: string): Promise<StepOutcome> {
  const answer = await context.driver.runAsync(tableRowsScript, [table]);
  const look = tableRowsLookOf(answer);
  if (look === undefined) {
    const note = `The runs table's rows couldn't be read (${JSON.stringify(answer) ?? "no answer"}).`;
    return { passed: false, code: "TABLE_ROWS_UNREAD", note };
  }
  return tableRowsLookOutcome(look);
}

/** No box round a day's rows, and a 1px line parting two runs of one day. */
export function tableRowsLookOutcome(look: TableRowsLook): StepOutcome {
  const { sides, parting } = look;
  if (sides === null) {
    return { passed: false, code: "TABLE_ROWS_UNREAD", note: "The runs table has no row." };
  }
  if (sides.left !== "0px" || sides.right !== "0px") {
    const note = `A day's rows are boxed: the first cell's left border is ${sides.left} and the last cell's right border ${sides.right}.`;
    return { passed: false, code: "ROWS_BOXED", note };
  }
  if (parting === null) {
    return {
      passed: true,
      note: "No day lists two runs, so the line between two runs wasn't read.",
    };
  }
  if (parting === "1px") return { passed: true };
  const note = `The line between two runs of one day is ${parting} wide, not 1px.`;
  return { passed: false, code: "NO_ROW_LINE", note };
}

/** The page script's answer as a {@link TableRowsLook}, or `undefined` when it isn't one. */
export function tableRowsLookOf(answer: unknown): TableRowsLook | undefined {
  if (typeof answer !== "object" || answer === null) return undefined;
  const { sides, parting } = answer as Record<string, unknown>;
  if (sides !== null && typeof sides !== "object") return undefined;
  if (parting !== null && typeof parting !== "string") return undefined;
  return answer as TableRowsLook;
}

// Runs in the page. Two runs of one day are rows next to each other: a day's heading stands
// between days. A grouped List in the bordered look draws its box as the cells' sides.
const tableRowsScript = `
const [tableXpath, done] = arguments;
const table = document.evaluate(tableXpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
if (table === null) { done(null); return; }
const rows = [...table.querySelectorAll("[data-row-id]")];
const cellsOf = (row) => [...row.querySelectorAll("[role='gridcell']")];
const firstCells = rows.length === 0 ? [] : cellsOf(rows[0]);
const sides = firstCells.length === 0 ? null : {
  left: getComputedStyle(firstCells[0]).borderLeftWidth,
  right: getComputedStyle(firstCells[firstCells.length - 1]).borderRightWidth,
};
const second = rows.find((row) => row.previousElementSibling !== null && row.previousElementSibling.hasAttribute("data-row-id"));
const widths = second === undefined ? [] : cellsOf(second).map((cell) => getComputedStyle(cell, "::before").borderTopWidth);
const parting = widths.length === 0 ? null : widths.reduce((widest, width) => (Number.parseFloat(width) > Number.parseFloat(widest) ? width : widest));
done({ sides, parting });
`;
