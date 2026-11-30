import type { StepContext, StepOutcome } from "../runner.ts";
import { pollEveryMs, xpathString } from "../screen.ts";

/** Where the step's words live; `run-canvas-look.test.ts` checks each is still there. */
const runWordsFile = "packages/studio/features/runs/src/run-words.ts";

/** The run canvas's words the click test reads (`runs.run-canvas`). */
export const runCanvasText = {
  everyStep: { text: "Every step", file: runWordsFile },
  runFailed: { text: "Run failed", file: runWordsFile },
} as const;

/** The active tab's content pane, leaving out the hidden pages of earlier tabs. */
const pane = "//div[@data-tab-page and not(@hidden)]//*[@data-part='run-pane']";

/**
 * The run canvas's parts in the active tab's content pane: the docked card, an `aside` headed
 * Every step, and the run page's own `h1`, which the canvas keeps for screen readers only.
 */
export const runCanvasParts = {
  pane,
  dockedCard: `${pane}//aside[.//h2[normalize-space()=${xpathString(runCanvasText.everyStep.text)}]]`,
  pageHeading: `${pane}//h1[not(contains(concat(' ', normalize-space(@class), ' '), ' sr-only '))]`,
} as const;

/** The status dot's width against its card's: 18px on a 200px card, at any zoom. */
const dotToCard = 18 / 200;

/** One heading of the docked card, as drawn. */
export interface CardHeading {
  readonly text: string;
  readonly fontSize: string;
  readonly fontWeight: string;
  readonly textTransform: string;
}

/** A status dot against its card: their widths, and its centre less the card's top-right corner. */
export interface DotOnCard {
  readonly step: string;
  readonly card: number;
  readonly dot: number;
  readonly dx: number;
  readonly dy: number;
}

/** What the page script reads of the run on its canvas. */
export interface CanvasLook {
  readonly headings: readonly CardHeading[];
  /** Every step's line: its width and where it starts and ends; null when it isn't drawn. */
  readonly line: { readonly width: number; readonly top: number; readonly bottom: number } | null;
  /** The middle of each step mark that is drawn, top to bottom. */
  readonly marks: readonly number[];
  /** Each arrow's `stroke-width`, and whether the run went along it. */
  readonly arrows: readonly { readonly taken: boolean; readonly width: string | null }[];
  readonly dots: readonly DotOnCard[];
}

/**
 * Reads the run on its canvas in the content pane, and passes when it is drawn as
 * `runs.run-canvas-looks` and `workflows.canvas.run-look` say; `undefined` then, else the failure.
 * The canvas is lazy and Every step draws its marks once the run's log is read, so the docked card
 * shows before the rest: the pane is read again until it has arrows, dots and marks, for at most
 * `waitMs`, and the last read is judged.
 */
export async function canvasLookFailure(
  context: StepContext,
  waitMs: number,
): Promise<StepOutcome | undefined> {
  const { look, answer } = await drawnCanvas(context, waitMs);
  if (look === undefined) {
    const note = `The run's canvas couldn't be read (${JSON.stringify(answer) ?? "no answer"}).`;
    return { passed: false, code: "CANVAS_UNREAD", note };
  }
  return (
    headingsFailure(look) ??
    stepLineFailure(look) ??
    arrowsFailure(look) ??
    dotsFailure(look) ??
    marksFailure(look)
  );
}

/** Reads the pane until its canvas has every part drawn, and gives the last look read. */
async function drawnCanvas(
  context: StepContext,
  waitMs: number,
): Promise<{ look: CanvasLook | undefined; answer: unknown }> {
  let look: CanvasLook | undefined;
  let answer: unknown;
  for (let waited = 0; ; waited += pollEveryMs) {
    answer = await context.driver.runAsync(canvasLookScript, [pane]);
    look = canvasLookOf(answer) ?? look;
    if (look !== undefined && isDrawn(look)) return { look, answer };
    if (waited >= waitMs) return { look, answer };
    await context.sleep(pollEveryMs);
  }
}

/** Whether the canvas has its arrows and dots, and Every step its marks. */
function isDrawn(look: CanvasLook): boolean {
  return look.arrows.length > 0 && look.dots.length > 0 && look.marks.length > 0;
}

/** The docked card's two headings, Every step and Details, alike and in capitals. */
export function headingsFailure(look: CanvasLook): StepOutcome | undefined {
  const [first, ...others] = look.headings;
  const alike =
    first !== undefined &&
    others.length > 0 &&
    first.textTransform === "uppercase" &&
    others.every(
      (other) =>
        other.fontSize === first.fontSize &&
        other.fontWeight === first.fontWeight &&
        other.textTransform === first.textTransform,
    );
  if (alike) return undefined;
  const drawn = look.headings.map(
    (heading) =>
      `${heading.text}: ${heading.fontSize} ${heading.fontWeight} ${heading.textTransform}`,
  );
  const note = `The docked card's headings aren't drawn alike in capitals (${drawn.join("; ") || "none"}).`;
  return { passed: false, code: "CARD_HEADINGS_DIFFER", note };
}

/** With two or more steps, a 1px line from the first step's mark to the last's. */
export function stepLineFailure(look: CanvasLook): StepOutcome | undefined {
  const first = look.marks[0];
  const last = look.marks.at(-1);
  if (first === undefined || last === undefined || look.marks.length < 2) return undefined;
  const { line } = look;
  if (line === null) {
    const note = `Every step has ${look.marks.length} step marks and no line joining them.`;
    return { passed: false, code: "NO_STEP_LINE", note };
  }
  const within = (value: number, target: number) => Math.abs(value - target) <= 1;
  // A hairline: a 2px line is off, though its ends may be a pixel out.
  const hairline = Math.abs(line.width - 1) < 0.5;
  if (hairline && within(line.top, first) && within(line.bottom, last)) {
    return undefined;
  }
  const note = `Every step's line is ${line.width}px wide from ${line.top} to ${line.bottom}; the marks' middles are at ${first} and ${last}.`;
  return { passed: false, code: "STEP_LINE_OFF", note };
}

/** The arrows the run went along 2px wide, every other arrow 1.5px. */
export function arrowsFailure(look: CanvasLook): StepOutcome | undefined {
  if (look.arrows.length === 0) {
    return { passed: false, code: "NO_ARROWS", note: "The run's canvas draws no arrow." };
  }
  const wrong = look.arrows.filter((arrow) => arrow.width !== (arrow.taken ? "2" : "1.5"));
  if (wrong.length === 0) return undefined;
  const drawn = wrong.map((arrow) => `${arrow.taken ? "taken" : "other"} ${arrow.width}`);
  const note = `The path taken should be 2 wide and every other arrow 1.5; drawn: ${drawn.join(", ")}.`;
  return { passed: false, code: "ARROW_WIDTHS_OFF", note };
}

/** Each status dot 18 : 200 of its card, centred on the card's top-right corner. */
export function dotsFailure(look: CanvasLook): StepOutcome | undefined {
  if (look.dots.length === 0) {
    return {
      passed: false,
      code: "NO_STATUS_DOT",
      note: "No step card on the run's canvas has a dot.",
    };
  }
  const misSized = look.dots.find((each) => Math.abs(each.dot / each.card - dotToCard) > 0.005);
  if (misSized !== undefined) {
    const note = `${misSized.step}'s dot is ${misSized.dot} wide on a ${misSized.card} card, not 18 : 200.`;
    return { passed: false, code: "DOT_SIZE_OFF", note };
  }
  // A pixel and a half at the card's own scale: the dot is placed from inside the card's border.
  const offCorner = look.dots.find(
    (each) => Math.max(Math.abs(each.dx), Math.abs(each.dy)) > (1.5 * each.card) / 200,
  );
  if (offCorner === undefined) return undefined;
  const note = `${offCorner.step}'s dot is centred ${offCorner.dx}, ${offCorner.dy} from its card's top-right corner.`;
  return { passed: false, code: "DOT_OFF_CORNER", note };
}

/**
 * At least one step mark in Every step. Checked last, so a canvas that never draws fails on its
 * arrows first; without it, a log that is never read would pass with the line unchecked.
 */
export function marksFailure(look: CanvasLook): StepOutcome | undefined {
  if (look.marks.length > 0) return undefined;
  const note = `${runCanvasText.everyStep.text} draws no step mark, so its line wasn't read.`;
  return { passed: false, code: "NO_STEP_MARKS", note };
}

/** The page script's answer as a {@link CanvasLook}, or `undefined` when it isn't one. */
export function canvasLookOf(answer: unknown): CanvasLook | undefined {
  if (typeof answer !== "object" || answer === null) return undefined;
  const { headings, line, marks, arrows, dots } = answer as Record<string, unknown>;
  const lists = [headings, marks, arrows, dots];
  if (!lists.every(Array.isArray) || (line !== null && typeof line !== "object")) {
    return undefined;
  }
  return answer as CanvasLook;
}

// Runs in the page. The kit draws each Every step row in two layouts and hides one, so a mark with
// no size is left out. The canvas's dots and cards are read as drawn, so the fit's zoom is in both.
const canvasLookScript = `
const [paneXpath, done] = arguments;
const pane = document.evaluate(paneXpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
if (pane === null) { done(null); return; }
const card = pane.querySelector("aside:not([hidden])");
const headings = card === null ? [] : [...card.querySelectorAll("h2")].map((heading) => {
  const style = getComputedStyle(heading);
  return { text: heading.textContent.trim(), fontSize: style.fontSize, fontWeight: style.fontWeight, textTransform: style.textTransform };
});
const lineElement = card === null ? null : card.querySelector("[data-part='step-line']");
const lineBox = lineElement === null ? null : lineElement.getBoundingClientRect();
const line = lineBox === null ? null : { width: lineBox.width, top: lineBox.top, bottom: lineBox.bottom };
const marks = card === null ? [] : [...card.querySelectorAll("[data-step-mark]")]
  .map((mark) => mark.getBoundingClientRect())
  .filter((box) => box.width > 0 && box.height > 0)
  .map((box) => box.top + box.height / 2);
const arrows = [...pane.querySelectorAll("svg > g")]
  .filter((group) => group.querySelector(":scope > path") !== null && group.querySelector(":scope > polygon") !== null)
  .map((group) => ({ taken: group.hasAttribute("data-taken"), width: group.querySelector(":scope > path").getAttribute("stroke-width") }));
const dots = [...pane.querySelectorAll("button[data-step]")].flatMap((stepCard) => {
  const dot = stepCard.querySelector("[data-testid='status-dot']");
  if (dot === null) return [];
  const cardBox = stepCard.getBoundingClientRect();
  const dotBox = dot.getBoundingClientRect();
  return [{
    step: stepCard.getAttribute("data-step"),
    card: cardBox.width,
    dot: dotBox.width,
    dx: dotBox.left + dotBox.width / 2 - cardBox.right,
    dy: dotBox.top + dotBox.height / 2 - cardBox.top,
  }];
});
done({ headings, line, marks, arrows, dots });
`;
