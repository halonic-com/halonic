import type { CanvasLook } from "./run-canvas-look.ts";

/** A docked card heading's look: a label's small capitals. */
export const label = { fontSize: "12px", fontWeight: "500", textTransform: "uppercase" } as const;

/**
 * A run of three steps drawn as the run canvas's looks say: two headings alike, a 1px line from
 * the first mark's middle to the last's, the path taken 2 wide, and 18 : 200 dots on the corner.
 */
export const drawnLook: CanvasLook = {
  headings: [
    { text: "Every step", ...label },
    { text: "Details", ...label },
  ],
  line: { width: 1, top: 110, bottom: 190 },
  marks: [110, 150, 190],
  arrows: [
    { taken: true, width: "2" },
    { taken: false, width: "1.5" },
  ],
  dots: [{ step: "write", card: 160, dot: 14.4, dx: 0.4, dy: -0.4 }],
};

/** The docked card as it first shows: the canvas and Every step's marks not drawn yet. */
export const undrawn: CanvasLook = { ...drawnLook, line: null, marks: [], arrows: [], dots: [] };
