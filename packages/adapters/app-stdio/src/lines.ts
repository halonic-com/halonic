import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { formatPath, parse, type Schema } from "@halonicjs/schema-kit";

/** What {@link readFrames} does with each line. */
export interface FrameHandlers<Frame> {
  /** A line that is a valid frame. */
  readonly onFrame: (frame: Frame) => void;
  /** A line that isn't, with why, so the other side can be told instead of the line being lost. */
  readonly onUnreadable: (reason: string) => void;
}

/** Why `line` is not a frame of `schema`, or the frame. */
function frameOf<Frame>(
  schema: Schema<Frame>,
  line: string,
): { frame: Frame } | { reason: string } {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return { reason: `A line wasn't JSON: ${line.slice(0, 80)}` };
  }
  const parsed = parse(schema, value);
  if (parsed.ok) {
    return { frame: parsed.value };
  }
  const [issue] = parsed.error;
  return {
    reason: `A line isn't a frame: ${issue ? `${formatPath(issue.path)} ${issue.message}` : "unknown shape"}.`,
  };
}

/** An error as an `Error`, for a stream that emitted something else. */
function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Reads one JSON frame per line from `input`, checked against `schema`.
 * Empty lines are skipped.
 *
 * @returns a promise that settles when `input` ends, with `undefined`, or
 *   fails, with its error (such as a socket's `ECONNRESET`); it never rejects,
 *   so a broken connection can't crash the process
 */
export function readFrames<Frame>(
  input: Readable,
  schema: Schema<Frame>,
  handlers: FrameHandlers<Frame>,
): Promise<Error | undefined> {
  const lines = createInterface({ input, crlfDelay: Number.POSITIVE_INFINITY });
  lines.on("line", (line) => {
    if (line.trim() === "") {
      return;
    }
    const read = frameOf(schema, line);
    if ("frame" in read) {
      handlers.onFrame(read.frame);
    } else {
      handlers.onUnreadable(read.reason);
    }
  });
  return new Promise((resolve) => {
    let settled = false;
    const settle = (error: Error | undefined) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(error);
      // readline doesn't close by itself after an input error.
      lines.close();
    };
    // readline passes an input error on to its interface; both are heard, so neither crashes.
    lines.on("error", (error) => settle(asError(error)));
    input.on("error", (error) => settle(asError(error)));
    lines.once("close", () => settle(undefined));
  });
}

/**
 * Writes frames to one output, one line of JSON each, and stops writing once
 * the output has failed (such as `EPIPE` after the other process exited) or
 * ended, instead of throwing.
 */
export class FrameWriter {
  private open = true;
  private readonly output: Writable;

  /**
   * @param onFailed - receives the output's error once, when it fails
   */
  constructor(output: Writable, onFailed: (error: Error) => void) {
    this.output = output;
    let failed = false;
    output.on("error", (error) => {
      this.open = false;
      if (!failed) {
        failed = true;
        onFailed(asError(error));
      }
    });
    output.once("close", () => {
      this.open = false;
    });
    output.once("finish", () => {
      this.open = false;
    });
  }

  /** Whether frames can still be written. */
  get writable(): boolean {
    return this.open && this.output.writable;
  }

  /** Writes one frame. @returns `false`, writing nothing, when the output has failed or ended */
  write(frame: unknown): boolean {
    if (!this.writable) {
      return false;
    }
    this.output.write(`${JSON.stringify(frame)}\n`);
    return true;
  }

  /** Ends the output, once. */
  end(): void {
    if (this.writable) {
      this.open = false;
      this.output.end();
    }
  }
}
