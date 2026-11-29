import { parsePaint, withPaint } from "./paint.ts";
import { openProblem, parseTimings } from "./parse-timings.ts";
import { formatSummary, OPEN_BUDGET_MS } from "./summary.ts";

/** What the commands read and write; `cli.ts` gives the real ones. */
export interface CommandIo {
  print(text: string): void;
  /** The file's text, or "" when it doesn't exist. */
  readText(file: string): string;
  /** Puts `folder` in the Studio's Recent on DevTools `port`; answers what the page said. */
  remember(port: number, folder: string): Promise<unknown>;
  /** The Studio page's paint entries on DevTools `port`, as the paint script answered them. */
  paint(port: number): Promise<unknown>;
}

/** The usage line, printed for an unknown command. */
export const USAGE =
  "usage: cli.ts remember <devtools port> <folder> | paint <devtools port> | summary <shell.log> [budget ms] [--paint=<paint.json>]";

const PAINT_FLAG = "--paint=";

/**
 * Runs one command and answers its exit code: `remember <port> <folder>`, `paint <port>`, which
 * prints the page's paint entries as JSON, or `summary <shell.log> [budget ms]
 * [--paint=<paint.json>]`, which prints the timings table as Markdown, with the paint rows when
 * given, and answers 1 when the open is flagged.
 */
export async function runCommand(args: readonly string[], io: CommandIo): Promise<number> {
  const paintFile = args.find((arg) => arg.startsWith(PAINT_FLAG))?.slice(PAINT_FLAG.length);
  const [command, first = "", second] = args.filter((arg) => !arg.startsWith(PAINT_FLAG));
  if (command === "remember" && second !== undefined) {
    io.print(String(await io.remember(Number(first), second)));
    return 0;
  }
  if (command === "paint") {
    io.print(JSON.stringify(await io.paint(Number(first))));
    return 0;
  }
  if (command === "summary") {
    const budget = second === undefined ? OPEN_BUDGET_MS : Number(second);
    const paint = paintFile === undefined ? [] : parsePaint(io.readText(paintFile));
    const timings = withPaint(parseTimings(io.readText(first)), paint);
    io.print(formatSummary(timings, budget));
    return openProblem(timings, budget) === undefined ? 0 : 1;
  }
  io.print(USAGE);
  return 2;
}
