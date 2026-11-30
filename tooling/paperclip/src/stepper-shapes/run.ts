import { openShapeTasks, readFinishedRequests, readTaskPlace } from "./board.ts";
import { paperclipHttp } from "./http.ts";
import { type FinishedRequest, repeatedShapes, shapesReport } from "./shape.ts";

/** What the command reads from its surroundings, so a test can hand in fakes. */
export interface StepperShapesInput {
  readonly args: readonly string[];
  /** `PAPERCLIP_API_URL`, `PAPERCLIP_API_KEY` and `PAPERCLIP_COMPANY_ID` for the board. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly readFile: (path: string) => Promise<string>;
  readonly fetch: typeof fetch;
}

/** What the command prints, and its exit code: 0 done, 1 failed, 2 wrong use. */
export interface StepperShapesOutput {
  readonly exitCode: 0 | 1 | 2;
  readonly text: string;
}

/** How to call the command. */
export const stepperShapesUsage =
  "usage: stepper-shapes [--from <finished-requests.json>] [--open-tasks <parent task, such as HAL-17488>]";

interface Options {
  readonly from?: string;
  readonly openTasksUnder?: string;
}

function parseOptions(args: readonly string[]): Options | string {
  let options: Options = {};
  for (let index = 0; index < args.length; index += 2) {
    const [flag, value] = [args[index], args[index + 1]];
    if (value === undefined) return stepperShapesUsage;
    if (flag === "--from") options = { ...options, from: value };
    else if (flag === "--open-tasks" && /^[A-Z]+-[1-9]\d*$/.test(value))
      options = { ...options, openTasksUnder: value };
    else return stepperShapesUsage;
  }
  if (options.from !== undefined && options.openTasksUnder !== undefined) {
    return "--open-tasks reads the board, so it can't take --from.";
  }
  return options;
}

// One line of printable characters: fetch refuses any other header value with
// an error that quotes it, and the command prints its errors.
const printableKey = /^[\x21-\x7E]+$/;

function boardOf(env: StepperShapesInput["env"], fetcher: typeof fetch) {
  const { PAPERCLIP_API_URL: url, PAPERCLIP_API_KEY: key, PAPERCLIP_COMPANY_ID: company } = env;
  if (url === undefined || key === undefined || company === undefined) {
    const missing = "PAPERCLIP_API_URL, PAPERCLIP_API_KEY and PAPERCLIP_COMPANY_ID";
    return `the board needs ${missing}, or use --from.`;
  }
  if (!printableKey.test(key)) return "PAPERCLIP_API_KEY isn't one line of printable characters.";
  return { http: paperclipHttp(url, key, fetcher), companyId: company };
}

async function fromFile(input: StepperShapesInput, path: string): Promise<FinishedRequest[]> {
  const parsed: unknown = JSON.parse(await input.readFile(path));
  if (!Array.isArray(parsed)) throw new Error(`${path} isn't a list of finished requests`);
  return parsed.map((each: { task?: unknown; request?: unknown }) => ({
    task: String(each.task),
    request: each.request,
  }));
}

async function fromBoard(
  input: StepperShapesInput,
  options: Options,
): Promise<StepperShapesOutput> {
  const board = boardOf(input.env, input.fetch);
  if (typeof board === "string") return { exitCode: 2, text: `stepper-shapes: ${board}` };
  const shapes = repeatedShapes(await readFinishedRequests(board.http.get, board.companyId));
  const report = shapesReport(shapes);
  if (options.openTasksUnder === undefined) return { exitCode: 0, text: report };
  const place = await readTaskPlace(board.http.get, board.companyId, options.openTasksUnder);
  const opened = await openShapeTasks(board.http.get, board.http.post, place, shapes);
  const openedLines =
    opened.length === 0 ? ["Opened no new task."] : opened.map((t) => `Opened: ${t}`);
  return { exitCode: 0, text: [report, ...openedLines].join("\n") };
}

/**
 * The `stepper-shapes` command: prints the stepper shapes seen 3 or more
 * times, from a file of finished requests (`--from`) or from our board, and
 * with `--open-tasks <parent>` opens a task per shape under that parent.
 */
export async function runStepperShapes(input: StepperShapesInput): Promise<StepperShapesOutput> {
  const options = parseOptions(input.args);
  if (typeof options === "string") return { exitCode: 2, text: `stepper-shapes: ${options}` };
  try {
    if (options.from === undefined) return await fromBoard(input, options);
    const requests = await fromFile(input, options.from);
    return { exitCode: 0, text: shapesReport(repeatedShapes(requests)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 1, text: `stepper-shapes: ${message}` };
  }
}
