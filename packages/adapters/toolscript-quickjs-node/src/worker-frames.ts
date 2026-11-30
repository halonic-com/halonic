// The framing on the pipes between the parent and a run's worker process
// (HAL-19678, plan point 3): a 4-byte big-endian length, then that many
// bytes of UTF-8 JSON. Nothing else crosses the pipes, so a frame is the
// whole message, and a length over the cap is refused before its body is
// read or kept.

/** The longest frame body in bytes: 1 MiB. */
export const maxFrameBytes = 1024 * 1024;

const headerBytes = 4;

/** A frame the reader refuses; the parent kills the worker on it. */
export class FrameError extends Error {
  override readonly name = "FrameError";
}

/** Whether `value` as JSON fits in one frame. */
export function fitsInFrame(value: unknown): boolean {
  return Buffer.byteLength(JSON.stringify(value), "utf8") <= maxFrameBytes;
}

/** `value` as one frame: its length, then its JSON. */
export function encodeFrame(value: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(value), "utf8");
  if (body.length > maxFrameBytes) {
    throw new FrameError(`A frame is at most ${maxFrameBytes} bytes, not ${body.length}.`);
  }
  const header = Buffer.alloc(headerBytes);
  header.writeUInt32BE(body.length);
  return Buffer.concat([header, body]);
}

/**
 * Cuts the bytes of one pipe into frames. It holds at most one frame's
 * bytes: a header that names a longer body, or a body that isn't JSON,
 * throws {@link FrameError} at once.
 */
export class FrameReader {
  #pending: Buffer = Buffer.alloc(0);

  /**
   * The frames `chunk` completes, parsed, in order.
   *
   * @throws FrameError on an oversize length or a body that isn't JSON
   */
  push(chunk: Buffer): unknown[] {
    this.#pending = this.#pending.length === 0 ? chunk : Buffer.concat([this.#pending, chunk]);
    const frames: unknown[] = [];
    for (;;) {
      if (this.#pending.length < headerBytes) return frames;
      const length = this.#pending.readUInt32BE(0);
      if (length > maxFrameBytes) {
        throw new FrameError(`A frame is at most ${maxFrameBytes} bytes, not ${length}.`);
      }
      if (this.#pending.length < headerBytes + length) return frames;
      const body = this.#pending.subarray(headerBytes, headerBytes + length);
      this.#pending = this.#pending.subarray(headerBytes + length);
      frames.push(parsedBody(body));
    }
  }

  /** Whether part of a frame is still waiting for its bytes. */
  get partial(): boolean {
    return this.#pending.length > 0;
  }
}

function parsedBody(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new FrameError("A frame's body isn't JSON.");
  }
}
