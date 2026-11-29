import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathOrWhyNot, placesList, pollEveryMs, xpathString } from "../screen.ts";
import { keys, type Rect } from "../webdriver.ts";
import { buttonLabels } from "../words.ts";
import { focusMainWindow } from "./feedback-offline.ts";
import { failure, menuOf, waitForCount } from "./files-kit.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { inWideWindow } from "./wide-window.ts";

/** How long the Help menu, the overlay or the still in its box may take to show or go. */
const shownWaitMs = 10_000;

/** The sidebar's Help row, a kit Menu's trigger (`places-list.tsx`). */
export const helpButton = `(${placesList}//button[@aria-haspopup='menu' and normalize-space()=${xpathString(buttonLabels.help.text)}])[1]`;

/** The selection overlay, a modal `<dialog>` (`feedback-overlay.tsx`). */
export const feedbackOverlay = "//dialog[@open][@data-feedback-overlay]";

/** The still the shell took at the press, drawn inside the box (`frozen-box.tsx`). */
export const frozenBox = `${feedbackOverlay}//canvas[@data-feedback-frozen]`;

/** What {@link frozenSizesScript} reads: the canvas's size and the still's, or why it has none. */
export interface FrozenSizes {
  readonly canvas: { readonly width: number; readonly height: number } | null;
  readonly still: { readonly width: number; readonly height: number } | string;
}

/**
 * The feedback overlay's box shows the still the shell took at the press (HAL-21543, after #7099):
 * with Studio's Help menu open, Ctrl+Shift+F shows the overlay, which closes the menu as any modal
 * does, and a box dragged over where the menu was holds a canvas the size of the still. The page
 * falls back to the live window when the still doesn't come, with only a console line, so a
 * missing grant or a failed transfer in the installed app fails here instead. Whether the
 * picture is right stays a judgement of looks; this checks that it arrives. It runs before
 * Disconnect: the window lets the shortcut through unheard while Studio isn't connected to
 * Paperclip (studio-preview run 46247571161).
 */
export const feedbackFrozenBox: Step = {
  id: "feedback-frozen-box",
  title: "The feedback overlay closes the Help menu and its box shows the still",
  requirements: ["feedback.overlay", "studio.src-tauri.feedback-capture"],
  needs: ["connect-paperclip"],
  run: (context) => inWideWindow(context, () => onDemo(context)),
};

async function onDemo(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  await focusMainWindow(context);
  return frozenBoxOverMenu(context);
}

/** Opens Help, presses the shortcut, drags a box over the menu and reads the still in it. */
export async function frozenBoxOverMenu(context: StepContext): Promise<StepOutcome> {
  const notClicked = await clickXPathOrWhyNot(context, helpButton, shownWaitMs);
  if (notClicked !== undefined) {
    return failure(
      context,
      "NO_HELP_ROW",
      `The sidebar's Help couldn't be clicked: ${notClicked}.`,
    );
  }
  const menu = menuOf((await context.driver.attribute(helpButton, "id")) ?? "");
  if (!(await menuShown(context, menu, true))) {
    return failure(context, "NO_HELP_MENU", "Help opened no menu.");
  }
  const where = await context.driver.rect(menu);
  if (!(await shortcutUntilOverlay(context))) {
    await context.driver.pressKeys([keys.escape]);
    return failure(context, "NO_OVERLAY", "Ctrl+Shift+F showed no selection overlay.");
  }
  const outcome = await overMenu(context, menu, where);
  // Esc ends the feedback. The held button goes only once the overlay has been checked: let go
  // over an overlay Esc left open, it would select the box, which takes the overlay away too.
  await context.driver.pressKeysDuringDrag([keys.escape]);
  const gone = await waitForCount(context, feedbackOverlay, (count) => count === 0);
  await context.driver.releaseDrag();
  if (!outcome.passed || gone) return outcome;
  return failure(context, "OVERLAY_STAYED", "Esc left the selection overlay open.");
}

/** With the overlay open: the menu has closed, and a box over where it was shows the still. */
async function overMenu(context: StepContext, menu: string, where: Rect): Promise<StepOutcome> {
  if (!(await menuShown(context, menu, false))) {
    return failure(context, "MENU_STAYED_OPEN", "The Help menu stayed open under the overlay.");
  }
  const to = { x: where.x + where.width, y: where.y + where.height };
  await context.driver.holdDrag({ x: where.x, y: where.y }, to);
  const shown = await waitForCount(context, frozenBox, (count) => count > 0);
  const sizes = await frozenSizes(context);
  if (!shown || sizes.canvas === null) {
    const said = `No [data-feedback-frozen] showed while a box was drawn; the step's own call for the still ${stillAnswer(sizes.still)}.`;
    return failure(context, "NO_FROZEN_BOX", said);
  }
  if (typeof sizes.still === "string") {
    return failure(
      context,
      "NO_STILL",
      `The step's own call for the still ${stillAnswer(sizes.still)}.`,
    );
  }
  const { canvas, still } = sizes;
  if (canvas.width !== still.width || canvas.height !== still.height) {
    const said = `The box's canvas is ${canvas.width} × ${canvas.height}, the still ${still.width} × ${still.height}.`;
    return failure(context, "STILL_SIZE_DIFFERS", said);
  }
  return { passed: true };
}

/** The still's size, or the shell's refusal, for a note. */
function stillAnswer(still: FrozenSizes["still"]): string {
  if (typeof still === "string") return `was refused as ${still}`;
  return `answered ${still.width} × ${still.height}`;
}

/** Whether the menu shows (or has gone), with its trigger saying so, within {@link shownWaitMs}. */
async function menuShown(context: StepContext, menu: string, open: boolean): Promise<boolean> {
  for (let waited = 0; waited <= shownWaitMs; waited += pollEveryMs) {
    const expanded = await context.driver.attribute(helpButton, "aria-expanded").catch(() => "");
    const display = await context.driver.cssValue(menu, "display").catch(() => "");
    const shown = display !== "" && display !== "none";
    if (expanded === String(open) && shown === open) return true;
    await context.sleep(pollEveryMs);
  }
  return false;
}

/**
 * Presses Ctrl+Shift+F until the overlay shows, for at most {@link shownWaitMs}: a press while the
 * still is being taken goes unheard. Only while none shows, as a press while it shows ends it.
 */
async function shortcutUntilOverlay(context: StepContext): Promise<boolean> {
  for (let waited = 0; waited <= shownWaitMs; waited += pollEveryMs) {
    if ((await context.driver.count(feedbackOverlay).catch(() => 0)) > 0) return true;
    await context.driver.pressKeys([keys.control, keys.shift, "f"]);
    await context.sleep(pollEveryMs);
  }
  return false;
}

/** Reads the box's canvas and asks the shell for the still, as the overlay did. */
async function frozenSizes(context: StepContext): Promise<FrozenSizes> {
  const answer = await context.driver
    .runAsync(frozenSizesScript, [frozenBox])
    .catch((error: unknown) => ({ canvas: null, still: `no answer (${String(error)})` }));
  return readSizes(answer);
}

function readSizes(answer: unknown): FrozenSizes {
  if (typeof answer !== "object" || answer === null) {
    return { canvas: null, still: `an answer that isn't sizes (${String(answer)})` };
  }
  const { canvas, still } = answer as Record<string, unknown>;
  return {
    canvas: readSize(canvas) ?? null,
    still: typeof still === "string" ? still : (readSize(still) ?? "an answer without a size"),
  };
}

function readSize(value: unknown): { width: number; height: number } | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { width, height } = value as Record<string, unknown>;
  if (typeof width !== "number" || typeof height !== "number") return undefined;
  return { width, height };
}

// Runs in the page. The still's first 8 bytes are its width and height, little-endian u32s
// (`readStill` in studio-services' `tauri-feedback-capture.ts`); over Tauri's postMessage IPC the
// bytes come as a JSON array of numbers.
const frozenSizesScript = `
const [canvasXpath, done] = arguments;
const found = document.evaluate(canvasXpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
const node = found.singleNodeValue;
const canvas = node === null ? null : { width: node.width, height: node.height };
const internals = window.__TAURI_INTERNALS__;
if (internals === undefined) { done({ canvas, still: "no Tauri on this page" }); return; }
const headerOf = (answer) => {
  if (answer instanceof ArrayBuffer) return new Uint8Array(answer.slice(0, 8));
  if (ArrayBuffer.isView(answer)) return new Uint8Array(answer.buffer, answer.byteOffset, Math.min(8, answer.byteLength));
  if (Array.isArray(answer)) return Uint8Array.from(answer.slice(0, 8));
  return new Uint8Array(0);
};
internals.invoke("plugin:feedback|still").then((answer) => {
  const header = headerOf(answer);
  if (header.byteLength < 8) { done({ canvas, still: "an answer without a size" }); return; }
  const view = new DataView(header.buffer, header.byteOffset, 8);
  done({ canvas, still: { width: view.getUint32(0, true), height: view.getUint32(4, true) } });
}, (refusal) => done({ canvas, still: String(refusal) }));
`;
