import type { TeamRunSteps, TeamRunStepsQuery } from "@halonicjs/ports";
import type { PaperclipIds } from "./ids.ts";
import { asRecord, text } from "./json.ts";
import type { PaperclipReader } from "./reader.ts";
import { fitsSegment } from "./requests.ts";
import { RunLogSteps } from "./run-log-steps.ts";
import { bodyOf } from "./transport.ts";

/** How many runs' steps are held at once: the run going now and the last one, with room to spare. */
export const heldRunsLimit = 4;

/** How many bytes of log one request asks for. */
export const logReadBytes = 256 * 1024;

/** How many requests one read makes at most; a longer log goes on at the next read. */
export const logReadsPerCall = 8;

/** How many of the newest steps an answer carries at most. */
export const shownStepsLimit = 100;

/** The most steps a caller may ask for, with **Show earlier steps**: the agent host's route allows no more. */
export const askedStepsLimit = 200;

/** One run's steps so far and where its log was read up to, in bytes. */
interface HeldRun {
  steps: RunLogSteps;
  offset: number;
}

const utf8 = new TextEncoder();

/**
 * Reads runs' logs into their steps (`paperclip-client.run-steps`), each
 * run's from where the last read stopped. It checks once that a run is the
 * company's before reading its log. The steps are held in memory for the
 * few newest runs only and never written anywhere (Julian's rule 4).
 */
export class RunLogReads {
  readonly #reader: PaperclipReader;
  readonly #ids: PaperclipIds;
  readonly #company: string;
  readonly #now: () => Date;
  readonly #runs = new Map<string, HeldRun>();
  /** Each run's read going now, so a second read of the run waits for it. */
  readonly #turns = new Map<string, Promise<void>>();

  constructor(reader: PaperclipReader, ids: PaperclipIds, company: string, now: () => Date) {
    this.#reader = reader;
    this.#ids = ids;
    this.#company = company;
    this.#now = now;
  }

  /** The run's steps, or `undefined` for a run this connection doesn't have. */
  async steps(query: TeamRunStepsQuery): Promise<TeamRunSteps | undefined> {
    if (query.source !== this.#ids.source()) return undefined;
    const [id] = this.#ids.read(query.run, "run") ?? [];
    if (id === undefined || !fitsSegment("run", id)) return undefined;
    // Two reads of one run at once would share its held steps and offset, so
    // the log would be read twice and its steps kept twice: they take turns.
    return this.#oneAtATime(id, () => this.#readSteps(query, id));
  }

  async #readSteps(query: TeamRunStepsQuery, id: string): Promise<TeamRunSteps | undefined> {
    const held = await this.#held(id);
    if (held === undefined) return undefined;
    await this.#readOn(id, held);
    const all = held.steps.steps();
    const limit = Math.min(query.limit ?? shownStepsLimit, askedStepsLimit);
    return {
      source: this.#ids.source(),
      run: query.run,
      asOf: this.#now().toISOString(),
      readable: held.steps.readable,
      steps: all.slice(Math.max(0, all.length - limit)),
      total: all.length,
    };
  }

  /**
   * Runs `work` after the run's read going now has ended, failed or not. A
   * failure still reaches this call's caller; only the turn order ignores it.
   */
  #oneAtATime<T>(id: string, work: () => Promise<T>): Promise<T> {
    const before = this.#turns.get(id) ?? Promise.resolve();
    const result = before.then(work);
    const turn = result.then(
      () => undefined,
      () => undefined,
    );
    this.#turns.set(id, turn);
    void turn.then(() => {
      if (this.#turns.get(id) === turn) this.#turns.delete(id);
    });
    return result;
  }

  /** The run's held steps, read for the first time when it is the company's. */
  async #held(id: string): Promise<HeldRun | undefined> {
    const known = this.#runs.get(id);
    if (known !== undefined) {
      // Newest last, so the run read longest ago is the first to go.
      this.#runs.delete(id);
      this.#runs.set(id, known);
      return known;
    }
    const answer = await this.#reader.send("getRun", { path: { run: id } });
    if (answer.kind === "failed" && answer.failure === "not-found") return undefined;
    const run = asRecord(bodyOf("getRun", answer));
    if (text(run, "companyId") !== this.#company) return undefined;
    const held = { steps: new RunLogSteps(), offset: 0 };
    this.#runs.set(id, held);
    for (const oldest of this.#runs.keys()) {
      if (this.#runs.size <= heldRunsLimit) break;
      this.#runs.delete(oldest);
    }
    return held;
  }

  /**
   * Reads the log on from the held offset. Only whole lines are read: a
   * line the answer cut off is read again next time, unless the answer
   * reached the end of the log, where the last line may have no line break.
   */
  async #readOn(id: string, held: HeldRun): Promise<void> {
    for (let request = 0; request < logReadsPerCall; request += 1) {
      const answer = asRecord(
        await this.#reader.read("readRunLog", {
          path: { run: id },
          query: { offset: String(held.offset), limitBytes: String(logReadBytes) },
        }),
      );
      const content = text(answer, "content") ?? "";
      const atEnd = utf8.encode(content).length < logReadBytes;
      const lines = content.slice(0, content.lastIndexOf("\n") + 1);
      const whole = atEnd && isWholeLine(content.slice(lines.length)) ? content : lines;
      held.steps.read(whole);
      held.offset += utf8.encode(whole).length;
      if (atEnd || whole === "") return;
    }
  }
}

/** Whether a last line with no line break is whole: one the writer is still writing isn't JSON yet. */
function isWholeLine(line: string): boolean {
  if (line === "") return true;
  try {
    JSON.parse(line);
    return true;
  } catch {
    return false;
  }
}
