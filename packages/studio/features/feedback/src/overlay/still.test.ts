import { readStill } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { overlayScreen, releasedArea } from "./drag.ts";

function answer(width: number, height: number, pixels: number): Uint8Array {
  const bytes = new Uint8Array(8 + pixels * 4);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, width, true);
  header.setUint32(4, height, true);
  return bytes;
}

verifies("feedback.overlay", () => {
  it("reads the still's size, then its rows, and refuses a torn one", () => {
    const still = readStill(answer(3, 2, 6).buffer);
    expect([still.width, still.height, still.rgba.length]).toEqual([3, 2, 24]);
    expect(readStill(answer(3, 2, 6)).width).toBe(3);
    expect(() => readStill(answer(3, 2, 5))).toThrow("aren't 3 × 2 pixels");
    expect(() => readStill(new Uint8Array(4))).toThrow("no size");
    expect(() => readStill("gone")).toThrow("isn't bytes");
  });

  it("reads the still from a list of bytes, as Tauri's postMessage IPC answers, and refuses a non-byte", () => {
    const listed = Array.from(answer(3, 2, 6));
    expect(readStill(listed).width).toBe(3);
    expect(() => readStill([...listed.slice(0, -1), 256])).toThrow("isn't bytes");
    expect(() => readStill([...listed.slice(0, -1), "1"])).toThrow("isn't bytes");
  });

  it("reads only a view's own bytes, not the rest of its buffer", () => {
    // A 3 × 2 answer is 32 bytes; the 4 bytes on each side of the view belong to something else (#6567).
    const wide = new Uint8Array(40);
    wide.set(answer(3, 2, 6), 4);
    const still = readStill(wide.subarray(4, 36));
    expect([still.width, still.height, still.rgba.byteLength]).toEqual([3, 2, 24]);
  });

  it("scales a box by the still's pixels per CSS pixel, and keeps none under 8 × 8", () => {
    const still = readStill(answer(300, 150, 300 * 150).buffer);
    const screen = overlayScreen(still, { width: 200, height: 100 });
    expect(releasedArea(screen, { x: 10, y: 20, width: 8, height: 8 })).toEqual({
      left: 15,
      top: 30,
      width: 12,
      height: 12,
    });
    expect(releasedArea(screen, { x: 10, y: 20, width: 7, height: 50 })).toBeUndefined();
  });
});
