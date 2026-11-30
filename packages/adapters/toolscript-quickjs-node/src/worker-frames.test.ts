import { describe, expect, it } from "vitest";
import { encodeFrame, FrameError, FrameReader, maxFrameBytes } from "./worker-frames.ts";

describe("FrameReader", () => {
  it("gives back each frame, however the bytes are cut", () => {
    const bytes = Buffer.concat([encodeFrame({ type: "ready" }), encodeFrame("ä")]);
    const reader = new FrameReader();
    const frames = [...bytes].flatMap((byte) => reader.push(Buffer.from([byte])));
    expect(frames).toEqual([{ type: "ready" }, "ä"]);
    expect(reader.partial).toBe(false);
  });

  it("refuses a length over the cap before its body arrives, and a body that isn't JSON", () => {
    const header = Buffer.alloc(4);
    header.writeUInt32BE(maxFrameBytes + 1);
    expect(() => new FrameReader().push(header)).toThrow(FrameError);
    expect(() => new FrameReader().push(Buffer.from([0, 0, 0, 1, 0x7b]))).toThrow(FrameError);
  });

  it("never writes a frame over the cap", () => {
    expect(() => encodeFrame("x".repeat(maxFrameBytes))).toThrow(FrameError);
  });
});
