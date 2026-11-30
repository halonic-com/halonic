/**
 * Reads the `timings` lines Studio's shell writes to `shell.log` (`studio.src-tauri.open-timings`,
 * HAL-19531) into rows of a step and its milliseconds (`open-timings.summary`).
 *
 * A line is `<UTC time> timings: <text>`; the texts are the shell's fixed sentences, so a line
 * whose text is none of them is skipped rather than guessed at.
 */

/** One row of the table: a step and how many milliseconds it took. */
export interface TimingRow {
  readonly step: string;
  readonly ms: number;
}

/** What the `timings` lines of one log say about Studio's start and its first open. */
export interface OpenTimings {
  /**
   * The rows, in the table's order: `page loaded` and its steps, `start` and its steps, the host's and an
   * engine's inner steps, `ready`, `engine`, `open`.
   */
  readonly rows: readonly TimingRow[];
  /** From the page's load to the first window's engine answer; undefined when unknown. */
  readonly openMs: number | undefined;
  /** How long the first window's engine took to answer or be refused; undefined when no line said. */
  readonly engineMs: number | undefined;
  /** The fixed kind of the first engine's refusal, such as `engine_failed`; undefined when it answered. */
  readonly refused: string | undefined;
}

const SOURCE = /^\S+ timings: (.*)$/;
/**
 * The agent host's own line on stderr, which the shell keeps under the host's
 * or an engine's source (HAL-21482).
 */
const INNER =
  /^\S+ (agent host|engine): timings: payload check (\d+) ms(?: \((digests|unpacked)\))?, module load (\d+) ms$/;
const HOST_START = /^the agent host started [^:]+: (.*) \((\d+) ms in all\)$/;
/** The shell's start until its first page loaded (HAL-21487). */
const FIRST_PAGE = /^the first page loaded after the shell started: (.*) \((\d+) ms in all\)$/;
const STEP = /^(.+) (\d+) ms$/;
const READY = /^Studio's start was ready (\d+) ms after the page loaded$/;
const ENGINE =
  /^a window's engine (?:answered in|was refused \(([a-z_]+)\) after) (\d+) ms(?:, asked (\d+) ms after the page loaded)?$/;

interface Engine {
  readonly took: number;
  readonly asked: number | undefined;
  readonly refused: string | undefined;
}

interface Seen {
  page?: readonly TimingRow[];
  start?: readonly TimingRow[];
  inner?: { "agent host"?: readonly TimingRow[]; engine?: readonly TimingRow[] };
  ready?: number;
  engine?: Engine;
}

/** The timings in `log`, the text of a `shell.log`; only the first start and the first engine count. */
export function parseTimings(log: string): OpenTimings {
  const seen: Seen = {};
  for (const line of log.split(/\r?\n/)) {
    const text = SOURCE.exec(line)?.[1];
    if (text !== undefined) note(seen, text);
    noteInner(seen, line);
  }
  const engine = seen.engine;
  const openMs =
    engine === undefined || engine.asked === undefined ? undefined : engine.asked + engine.took;
  const rows: TimingRow[] = [
    ...(seen.page ?? []),
    ...(seen.start ?? []),
    ...(seen.inner?.["agent host"] ?? []),
    ...(seen.inner?.engine ?? []),
  ];
  if (seen.ready !== undefined) rows.push({ step: "ready", ms: seen.ready });
  if (engine !== undefined) rows.push({ step: "engine", ms: engine.took });
  if (openMs !== undefined) rows.push({ step: "open", ms: openMs });
  return { rows, openMs, engineMs: engine?.took, refused: engine?.refused };
}

function note(seen: Seen, text: string): void {
  const page = FIRST_PAGE.exec(text);
  if (page !== null) {
    seen.page ??= stepRows("page loaded", page[1] ?? "", Number(page[2]));
    return;
  }
  const start = HOST_START.exec(text);
  if (start !== null) {
    seen.start ??= stepRows("start", start[1] ?? "", Number(start[2]));
    return;
  }
  const ready = READY.exec(text);
  if (ready !== null) {
    seen.ready ??= Number(ready[1]);
    return;
  }
  const engine = ENGINE.exec(text);
  if (engine !== null) {
    seen.engine ??= {
      refused: engine[1],
      took: Number(engine[2]),
      asked: engine[3] === undefined ? undefined : Number(engine[3]),
    };
  }
}

/** The first host's and the first engine's payload check and module load, as `<source>: <step>` rows. */
function noteInner(seen: Seen, line: string): void {
  const inner = INNER.exec(line);
  if (inner === null) return;
  const source = inner[1] === "engine" ? "engine" : "agent host";
  seen.inner ??= {};
  seen.inner[source] ??= [
    {
      step:
        inner[3] === undefined
          ? `${source}: payload check`
          : `${source}: payload check (${inner[3]})`,
      ms: Number(inner[2]),
    },
    { step: `${source}: module load`, ms: Number(inner[4]) },
  ];
}

/** `<name>` with the whole, then `<name>: <step>` for each step when there is more than one. */
function stepRows(name: string, steps: string, whole: number): readonly TimingRow[] {
  const parts = steps.split(", ").flatMap((part) => {
    const step = STEP.exec(part);
    return step === null ? [] : [{ step: `${name}: ${step[1]}`, ms: Number(step[2]) }];
  });
  return parts.length > 1 ? [{ step: name, ms: whole }, ...parts] : [{ step: name, ms: whole }];
}

/** Why the open is flagged: over `budgetMs`, refused, or never answered; undefined when it is fine. */
export function openProblem(timings: OpenTimings, budgetMs: number): string | undefined {
  if (timings.engineMs === undefined) return "no window's engine answered";
  if (timings.refused !== undefined) return `the window's engine was refused (${timings.refused})`;
  // Without the page's load, the engine's own wait is the least the open took.
  const took = timings.openMs ?? timings.engineMs;
  if (took > budgetMs) return `opening took ${took} ms, over the ${budgetMs} ms budget`;
  return undefined;
}
