/**
 * The shell and the page parts jsdom lacks, for the tests of the feedback in Studio's own window.
 * A test that uses them starts with `// @vitest-environment jsdom`.
 */
import { vi } from "vitest";

/** A still as the shell answers it: its size first, then its rows. */
function stillBytes(width: number, height: number): ArrayBuffer {
  const bytes = new Uint8Array(8 + width * height * 4);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, width, true);
  header.setUint32(4, height, true);
  return bytes.buffer;
}

/**
 * A shell whose `start` answers as `start` does, whose whole still is the 200 × 100 `start` names
 * and whose crop is 20 × 10.
 */
export function fakeShell(
  start: () => Promise<unknown> = async () => ({ width: 200, height: 100 }),
) {
  return {
    invoke: vi.fn(async (command: string, _args?: Record<string, unknown>): Promise<unknown> => {
      if (command === "plugin:feedback|start") return start();
      if (command === "plugin:feedback|still") return stillBytes(200, 100);
      if (command === "plugin:feedback|crop") return stillBytes(20, 10);
      return null;
    }),
  };
}

/** What the Send feedback dialog says and sends in these tests. */
export const details = {
  project: "Acme apps",
  assignee: "Robin",
  studioVersion: "0.2.0",
  mac: false,
  now: () => new Date("2026-11-25T17:04:05Z"),
};

const canvasPrototype = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;

/**
 * Gives jsdom what the overlay and the dialog use: `<dialog>`'s `showModal()` and `close()`, and a
 * canvas that draws nothing and makes a tiny PNG. A test calls it from `beforeEach`.
 */
export function stubDialogAndCanvas(): void {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
  canvasPrototype["getContext"] = () => ({
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData: () => undefined,
    drawImage: () => undefined,
  });
  vi.stubGlobal("ImageData", class {});
  canvasPrototype["toBlob"] = function toBlob(done: (blob: Blob | null) => void) {
    done(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }));
  };
}

/** Takes the canvas stubs away again. A test calls it from `afterEach`. */
export function unstubCanvas(): void {
  delete canvasPrototype["getContext"];
  delete canvasPrototype["toBlob"];
  vi.unstubAllGlobals();
}
