import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { settingsText } from "../words.ts";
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
const dot = `${railNav}//*[@data-rail-dot]`;

/**
 * The selected rail entry's drawing in dark (`shell.rail-dot-seat`, `shell.rail-inner-mark`;
 * HAL-21071): it is filled in the dark glass, its edge is in the text colour, the white dot reads
 * on it, and the inner marks' stroke reads on the glass at 3:1 or more. It sets Theme to Dark for
 * the check and back to System after it, whatever the check found.
 */
export const railDarkDrawing: Step = {
  id: "rail-dark-drawing",
  title: "In dark the selected rail drawing is on the glass, with its dot and marks readable",
  requirements: ["shell.rail-dot-seat", "shell.rail-inner-mark"],
  run: async (context) => {
    const opened = await openSection(context, settingsText.appearance.text);
    if (!opened.passed) return opened;
    const dark = await pickTheme(context, settingsText.themeDark.text, "dark");
    if (!dark.passed) return dark;
    const outcome = await checkInDark(context);
    const restored = await restoreSystem(context);
    return outcome.passed ? restored : outcome;
  },
};

async function restoreSystem(context: StepContext): Promise<StepOutcome> {
  const opened = await openSection(context, settingsText.appearance.text);
  if (!opened.passed) return opened;
  return pickTheme(context, settingsText.themeSystem.text, null);
}

async function checkInDark(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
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
  if (edge !== text) return fail("RAIL_EDGE", `its edge is ${edge}, not the text colour ${text}`);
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

function fail(code: string, said: string): StepOutcome {
  return { passed: false, code, note: `In dark, ${said}.` };
}

/** The WCAG contrast ratio of two `rgb(…)` colours; 0 when either isn't one (such as clear). */
export function contrast(first: string, second: string): number {
  const lights = [first, second].map(luminance);
  if (lights.some((light) => light === undefined)) return 0;
  const [a = 0, b = 0] = lights;
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function luminance(colour: string): number | undefined {
  const match = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(colour);
  if (match === null || match[4] === "0") return undefined;
  const [red = 0, green = 0, blue = 0] = match.slice(1, 4).map((part) => {
    const level = Number(part) / 255;
    return level <= 0.03928 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
