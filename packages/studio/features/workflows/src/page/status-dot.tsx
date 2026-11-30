import type { CSSProperties, ReactNode } from "react";
import type { StepMark } from "../start/run-strip.ts";
import { startWords } from "../start/start-words.ts";

/**
 * How a canvas is drawn: the editor's, or Runs' read-only one with its larger dots
 * (`workflows.canvas.run-look`).
 */
export type CanvasLook = "editor" | "run";

/**
 * The edge and the colour of each mark: the run page's **Every step** dot (component specs 23.5),
 * at 10 px on the editor's canvas and 18 px on Runs'. Every dot has a 1.5 px edge, in the fill's
 * own colour on a filled one, so in high contrast, where the fill turns into the background, the
 * edge still draws the dot (HAL-12946).
 */
const looks: Record<StepMark, string> = {
  done: "border-success text-on-success",
  failed: "border-danger text-on-danger",
  waiting: "border-warning text-warning",
  running: "border-accent text-accent",
  stopped: "border-fg-muted text-fg-muted",
};

/** Each mark's fill on the editor's canvas: a soft tint, or none, lets the canvas show through. */
const editorFills: Record<StepMark, string> = {
  done: "bg-success",
  failed: "bg-danger",
  waiting: "bg-warning-soft",
  running: "bg-accent-soft",
  stopped: "",
};

/**
 * Each mark's fill on Runs' canvas: the soft tint lies on an opaque `surface` ground, so the light
 * under the dot never shows through and hides the mark in the same colour (HAL-22140).
 */
const runFills: Record<StepMark, string> = {
  done: "bg-success",
  failed: "bg-danger",
  waiting: "bg-surface bg-linear-to-r from-warning-soft to-warning-soft",
  running: "bg-surface bg-linear-to-r from-accent-soft to-accent-soft",
  stopped: "bg-surface",
};

/** A line glyph in the dot's colour: 7 px, or 10 px in Runs' 18 px dot. */
function Glyph({ path }: { readonly path: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-[7px] group-data-[look=run]:size-2.5"
      fill="none"
      stroke="currentColor"
      aria-hidden
    >
      <path d={path} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The mark inside each dot, as on the run page: ✓, ×, ‖, the live dot, the square. */
const marks: Record<StepMark, ReactNode> = {
  done: <Glyph path="M3 8.5 6.5 12 13 4.5" />,
  failed: <Glyph path="M4.5 4.5l7 7m0-7-7 7" />,
  waiting: <Glyph path="M6 4.5v7m4-7v7" />,
  running: (
    <span className="size-1 rounded-full bg-current group-data-[look=run]:size-1.5 forced-color-adjust-none forced-colors:bg-[CanvasText]" />
  ),
  stopped: (
    <span className="size-1 bg-current group-data-[look=run]:size-1.5 forced-color-adjust-none forced-colors:bg-[CanvasText]" />
  ),
};

/**
 * A step card's status dot: how the step stands in the shown run, by its mark and its colour, so
 * colour is never alone (`workflows.canvas.status-dots`, 23 A11), and in words for assistive
 * technology. `style` places and sizes it on the card. On Runs' canvas it has a 2 px ring in the
 * ground's colour, so it stands clear of the card's corner, and it lies over the point of light
 * with an opaque fill, so only the light's glow shows round it (`workflows.canvas.run-look`).
 */
export function StatusDot({
  mark,
  look = "editor",
  style,
}: {
  readonly mark: StepMark;
  readonly look?: CanvasLook | undefined;
  readonly style: CSSProperties;
}) {
  const ground =
    look === "run" ? `z-[1] ring-2 ring-surface-subtle ${runFills[mark]}` : editorFills[mark];
  return (
    <span
      data-testid="status-dot"
      data-mark={mark}
      data-look={look}
      style={style}
      className={`group absolute flex items-center justify-center rounded-full border-[1.5px] ${looks[mark]} ${ground}`}
    >
      {marks[mark]}
      <span className="sr-only">{startWords.mark[mark]}</span>
    </span>
  );
}
