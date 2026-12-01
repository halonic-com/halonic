import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, placeNamed } from "../screen.ts";
import { screenText, settingsText } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { railNav } from "./rail-current.ts";
import { openSection, pickTheme } from "./settings-display.ts";
import { inWideWindow } from "./wide-window.ts";

/** `--color-rail-glass`, the dark glass the selected drawing is filled in. */
const darkGlass = "rgb(10, 22, 48)";

/** The least contrast the requirements ask of a mark on the glass. */
const leastContrast = 3;

const glass = `${railNav}//*[@data-rail-glass]`;
const solid = `${glass}//*[local-name()='path' and @fill='currentColor']`;
const marks = `${glass}//*[@data-rail-marks]//*[local-name()='path']`;
/** How long the Runs entry may take to show before the step gives up on clicking it. */
const selectedWaitMs = 5000;

const dot = `${railNav}//*[@data-rail-dot]`;

/**
 * The selected rail entry's drawing in dark (`shell.rail-dot-seat`, `shell.rail-inner-mark`;
 * HAL-21071): it is filled in the dark glass, its edge is in the text colour, the white dot reads
 * on it, and the inner marks' stroke reads on the glass at 3:1 or more; in light the marks' stroke
 * is clear. It selects Runs on the rail first, so an earlier step's open file can't decide the
 * entry it reads. It sets Theme to Dark for the check and back to System after it, whatever the
 * check found.
 */
export const railDarkDrawing: Step = {
  id: "rail-dark-drawing",
  title: "In dark the selected rail drawing is on the glass, with its dot and marks readable",
  requirements: ["shell.rail-dot-seat", "shell.rail-inner-mark"],
  run: async (context) => {
    const opened = await openSection(context, settingsText.appearance.text);
    if (!opened.passed) return opened;
    try {
      const dark = await pickTheme(context, settingsText.themeDark.text, "dark");
      if (!dark.passed) return dark;
      const outcome = await checkInDark(context);
      if (!outcome.passed) return outcome;
      return await checkClearInLight(context);
    } finally {
      await restoreSystem(context);
    }
  },
};

/** Light: the inner marks' stroke is transparent (`shell.rail-inner-mark`). */
async function checkClearInLight(context: StepContext): Promise<StepOutcome> {
  const opened = await openSection(context, settingsText.appearance.text);
  if (!opened.passed) return opened;
  const light = await pickTheme(context, settingsText.themeLight.text, "light");
  if (!light.passed) return light;
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  return inWideWindow(context, async () => {
    const mark = await context.driver.cssValue(marks, "stroke");
    if (alphaOf(mark) !== 0)
      return fail("RAIL_MARKS_SHOWN", `the inner marks' stroke is ${mark}, not clear`, "light");
    return { passed: true };
  });
}

async function restoreSystem(context: StepContext): Promise<StepOutcome> {
  const opened = await openSection(context, settingsText.appearance.text);
  if (!opened.passed) return opened;
  return pickTheme(context, settingsText.themeSystem.text, null);
}

async function checkInDark(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  const selected = await clickXPathWhenShown(
    context,
    placeNamed(screenText.runs.text),
    selectedWaitMs,
  );
  if (!selected) return fail("NO_RAIL_DRAWING", "the rail has no Runs entry to select");
  return inWideWindow(context, () => readDrawing(context));
}

async function readDrawing(context: StepContext): Promise<StepOutcome> {
  if ((await context.driver.count(solid)) === 0) {
    return fail("NO_RAIL_DRAWING", "the rail shows no selected drawing");
  }
  const { driver } = context;
  const fill = await driver.cssValue(solid, "fill");
  if (fill !== darkGlass)
    return fail("RAIL_NOT_GLASS", `the drawing is filled ${fill}, not ${darkGlass}`);
  const edge = await driver.cssValue(solid, "stroke");
  const text = await driver.cssValue(glass, "color");
  if (!sameColour(edge, text))
    return fail("RAIL_EDGE", `its edge is ${edge}, not the text colour ${text}`);
  const shown = await driver.cssValue(dot, "display");
  const visibility = await driver.cssValue(dot, "visibility");
  if (shown === "none" || visibility === "hidden") {
    return fail("RAIL_DOT_UNSEEN", "the dot is hidden");
  }
  const seen = await driver.cssValue(dot, "background-color");
  if (contrast(seen, fill) < leastContrast) {
    return fail("RAIL_DOT_UNSEEN", `the dot (${seen}) can't be seen on the glass`);
  }
  const mark = await driver.cssValue(marks, "stroke");
  if (contrast(mark, fill) < leastContrast) {
    return fail("RAIL_MARKS_UNSEEN", `the inner marks' stroke (${mark}) is under 3:1 on the glass`);
  }
  return { passed: true };
}

function fail(code: string, said: string, theme = "dark"): StepOutcome {
  return { passed: false, code, note: `In ${theme}, ${said}.` };
}

/** The alpha of an `rgb(…)` or `rgba(…)` colour; 1 for `rgb`, undefined when it isn't one. */
function alphaOf(colour: string): number | undefined {
  const match = rgbPattern.exec(colour);
  if (match === null) return undefined;
  return match[4] === undefined ? 1 : Number(match[4]);
}

/**
 * Whether two computed colours are one colour: WebView2 gives an SVG `stroke` as `rgb(…)` and a
 * `color` as `rgba(…, 1)`, so they are compared by channels, `rgb` read as alpha 1. Text that isn't
 * a colour is compared as it is.
 */
function sameColour(first: string, second: string): boolean {
  const one = channels(first);
  const two = channels(second);
  if (one === undefined || two === undefined) return first === second;
  return one.every((level, at) => level === two[at]) && alphaOf(first) === alphaOf(second);
}

const rgbPattern = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/;

/**
 * The WCAG contrast ratio of a colour over a background; a colour with some alpha is blended over
 * the background first, and 0 comes back when either isn't an `rgb(…)` colour or the colour is
 * clear.
 */
export function contrast(first: string, second: string): number {
  const base = channels(second);
  const top = channels(first);
  const alpha = alphaOf(first);
  if (base === undefined || top === undefined || alpha === undefined || alpha === 0) return 0;
  const blended = top.map((level, at) => level * alpha + (base[at] ?? 0) * (1 - alpha));
  const a = luminance(blended);
  const b = luminance(base);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function channels(colour: string): number[] | undefined {
  const match = rgbPattern.exec(colour);
  return match === null ? undefined : match.slice(1, 4).map(Number);
}

function luminance(levels: readonly number[]): number {
  const [red = 0, green = 0, blue = 0] = levels.map((part) => {
    const level = part / 255;
    return level <= 0.03928 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
