import type { SandboxPart } from "./sandbox-parts.ts";
import type { TestPaperclip } from "./test-paperclip.ts";
import type { KeyboardFocus } from "./top-level-windows.ts";
import type { Driver } from "./webdriver.ts";

/**
 * What one step found: passed, or failed with the error code the screen showed. A step that finds
 * the computer can't do what it checks, such as run WSL 2, is `skipped`, with why in its note.
 */
export type StepOutcome =
  | {
      passed: true;
      note?: string;
      skipped?: true;
      /** A screenshot the step took itself, kept instead of the runner's, such as a wide window's. */
      screenshot?: Uint8Array;
    }
  | { passed: false; code: string; note: string };

/** What a step gets to work with. */
export interface StepContext {
  /** The session on the installed Studio. */
  readonly driver: Driver;
  /** The throwaway Paperclip's address. */
  readonly paperclipUrl: string;
  /** Waits for the given time; tests pass one that returns at once. */
  readonly sleep: (milliseconds: number) => Promise<void>;
  /** The last `engine` and `agent host` lines of Studio's shell log, for evidence. */
  readonly shellLog: () => Promise<string>;
  /**
   * Opens a Start menu shortcut, such as "Halonic Messenger", as a person would; with `args`,
   * starts the shortcut's program with them instead, such as `--app ask`, which has no shortcut.
   */
  readonly openShortcut: (name: string, args?: readonly string[]) => Promise<void>;
  /**
   * The process images of the visible top-level windows whose image is named `exe`, such as
   * "Halonic Inbox.exe", one per window: the image window managers such as FancyZones key on.
   */
  readonly topLevelWindows: (exe: string) => Promise<string[]>;
  /** Where typing goes now: the foreground window's process image and whether its page has the focus. */
  readonly keyboardFocus: () => Promise<KeyboardFocus>;
  /** The handle of Studio's main window, which the session started on. */
  readonly mainWindow: string;
  /**
   * Approves, as the throwaway Paperclip's board, the sign-in Studio just
   * started there. Resolves to why it couldn't, or undefined once approved.
   */
  readonly approveSignIn: () => Promise<string | undefined>;
  /**
   * Presses `button` in a native dialog the shell shows, titled `dialog`, which WebDriver can't
   * reach, waiting at most `waitMs` for it. Resolves to why it couldn't, or undefined once pressed.
   */
  readonly pressShellDialog: (
    dialog: string,
    button: string,
    waitMs: number,
  ) => Promise<string | undefined>;
  /** The throwaway Paperclip's seeded records, read through its API to check a click landed. */
  readonly paperclip: TestPaperclip;
  /**
   * Lets Studio reach the throwaway Paperclip, or makes it unreachable, as a network that went
   * away would; a step that takes it away gives it back before it ends.
   */
  readonly setPaperclipReachable: (reachable: boolean) => void;
  /** The files of the demo Open demo made, so a step can seed what no click brings about. */
  readonly demoFiles: DemoFiles;
  /** The sandbox parts as the WSL setup would find them: their pins, beside the app or kept. */
  readonly sandboxParts: () => Promise<SandboxPart[]>;
  /**
   * Makes the folder `name` in Documents afresh with `files`, by their paths in it, and picks it
   * in the shell's folder picker once that shows, waiting at most `waitMs`. Resolves to why it
   * couldn't, or undefined once picked.
   */
  readonly pickNewFolder: (
    name: string,
    files: Readonly<Record<string, string>>,
    waitMs: number,
  ) => Promise<string | undefined>;
}

/** Reads and writes a file of the demo's folder, by its path in the demo, such as `providers/mock.yaml`. */
export interface DemoFiles {
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
}

/** One step of the click test, as a person would do it. */
export interface Step {
  /** A short id, used in the screenshot's file name. */
  readonly id: string;
  /** What the step checks, as the results table says it. */
  readonly title: string;
  /**
   * The repo's requirement ids the step checks on the installed app, such as
   * `messenger.not-connected`, shown in the results table (HAL-18862).
   */
  readonly requirements: readonly string[];
  /**
   * Part of the short check every build runs, whatever it changed: the app
   * installs, starts and its engine answers (HAL-18716 point 3).
   */
  readonly shortCheck?: boolean;
  /** The ids of earlier steps it can't do without; it is skipped when one didn't pass. */
  readonly needs?: readonly string[];
  /**
   * Starts on a fresh app: the runner closes every Halonic process and starts it again through
   * the Start menu's shortcut first, as a person quitting and reopening it would (HAL-19839).
   */
  readonly restartsFirst?: boolean;
  /** Clicks through the step and says whether the right screen showed. */
  run(context: StepContext): Promise<StepOutcome>;
}

/** One row of the results table. */
export interface StepResult {
  readonly number: number;
  readonly id: string;
  readonly title: string;
  readonly requirements: readonly string[];
  readonly verdict: "passed" | "failed" | "skipped" | "not run";
  readonly code?: string;
  readonly note?: string;
  readonly screenshot?: string;
}

/** Where the runner keeps a step's screenshot. */
export type SaveScreenshot = (fileName: string, png: Uint8Array) => Promise<void>;

/** Closes the app, starts it again and attaches, and returns the new context. */
export type RestartApp = () => Promise<StepContext>;

/**
 * Runs every step in order, with a screenshot after each one that ran. After
 * a failing step it restarts the app and goes on, so one run lists every
 * failure (the board, HAL-18353). A step whose needed step didn't pass is
 * "skipped"; if the app won't restart, the rest are "not run". A step that
 * restarts first fails as `NO_RESTART` when the app won't start again.
 */
export async function runSteps(
  steps: readonly Step[],
  first: StepContext,
  saveScreenshot: SaveScreenshot,
  restart: RestartApp,
): Promise<StepResult[]> {
  const results: StepResult[] = [];
  let context = first;
  let broken: string | undefined;
  for (const [index, step] of steps.entries()) {
    const number = index + 1;
    const row = { number, id: step.id, title: step.title, requirements: step.requirements };
    const unreached = notReached(step, row, results, broken);
    if (unreached !== undefined) {
      results.push(unreached);
      continue;
    }
    if (step.restartsFirst === true) {
      const fresh = await restarted(restart);
      if (typeof fresh === "string") {
        broken = `the app didn't restart for step ${number}: ${fresh}`;
        results.push({ ...row, verdict: "failed", code: "NO_RESTART", note: broken });
        continue;
      }
      context = fresh;
    }
    const result = await runAndRecord(step, row, context, saveScreenshot);
    results.push(result);
    if (result.verdict === "failed" && index < steps.length - 1) {
      const fresh = await restarted(restart);
      if (typeof fresh === "string")
        broken = `the app didn't restart after step ${number}: ${fresh}`;
      else context = fresh;
    }
  }
  return results;
}

/** The row of a step that doesn't run: one it needs didn't pass, or the app is gone. */
function notReached(
  step: Step,
  row: Pick<StepResult, "number" | "id" | "title" | "requirements">,
  results: readonly StepResult[],
  broken: string | undefined,
): StepResult | undefined {
  const missing = results.find(
    (result) => step.needs?.includes(result.id) && result.verdict !== "passed",
  );
  if (missing !== undefined)
    return { ...row, verdict: "skipped", note: `needs step ${missing.number}` };
  if (broken !== undefined) return { ...row, verdict: "not run", note: broken };
  return undefined;
}

/** The restarted app's context, or why it didn't start again. */
async function restarted(restart: RestartApp): Promise<StepContext | string> {
  try {
    return await restart();
  } catch (error) {
    return messageOf(error);
  }
}

async function runAndRecord(
  step: Step,
  row: Pick<StepResult, "number" | "id" | "title" | "requirements">,
  context: StepContext,
  saveScreenshot: SaveScreenshot,
): Promise<StepResult> {
  const outcome = await runOne(step, context);
  const screenshot = `${String(row.number).padStart(2, "0")}-${step.id}.png`;
  const saved = await takeScreenshot(context.driver, saveScreenshot, screenshot, outcome);
  const note = [outcome.note, saved].filter((part) => part !== undefined && part !== "").join(" ");
  const base = { ...row, screenshot, ...(note === "" ? {} : { note }) };
  if (outcome.passed) return { ...base, verdict: outcome.skipped === true ? "skipped" : "passed" };
  return { ...base, verdict: "failed", code: outcome.code };
}

async function runOne(step: Step, context: StepContext): Promise<StepOutcome> {
  try {
    return await step.run(context);
  } catch (error) {
    // A step that throws failed in the test itself, not on a screen: say so
    // with the message, so the table never blames the app for a driver error.
    return { passed: false, code: "STEP_ERROR", note: messageOf(error) };
  }
}

async function takeScreenshot(
  driver: Driver,
  save: SaveScreenshot,
  fileName: string,
  outcome: StepOutcome,
): Promise<string | undefined> {
  try {
    const kept = outcome.passed ? outcome.screenshot : undefined;
    await save(fileName, kept ?? (await driver.screenshot()));
    return undefined;
  } catch (error) {
    return `(no screenshot: ${messageOf(error)})`;
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
