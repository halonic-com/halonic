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

/**
 * Reads one JSON frame per line from `input`, checked against `schema`.
 * Empty lines are skipped.
 *
 * @returns a promise that settles when `input` ends
 */
export function readFrames<Frame>(
  input: Readable,
  schema: Schema<Frame>,
  handlers: FrameHandlers<Frame>,
): Promise<void> {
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
    lines.once("close", resolve);
  });
}

/** Writes one frame as a line of JSON. */
export function writeFrame(output: Writable, frame: unknown): void {
  output.write(`${JSON.stringify(frame)}\n`);
}
