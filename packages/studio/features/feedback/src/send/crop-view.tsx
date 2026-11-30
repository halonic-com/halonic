import { Button } from "@halonicjs/studio-kit";
import type { RefObject } from "react";
import { sizeLabel } from "../crop.ts";
import { feedbackWords } from "../feedback-words.ts";
import type { StillImage } from "../overlay/still.ts";
import type { StillState } from "../overlay/use-still.ts";
import { type PressedWindow, pressLine } from "./pressed-window.ts";
import { breathe, useShownAfterWait } from "./show-after.ts";

/**
 * The crop box's height: 220 px in a window 720 px or taller, less in a shorter one, down to 96 px,
 * so the dialog's notice and footnote stay above its footer (design on HAL-21364). It is the same
 * with or without the notice, so the dialog doesn't jump when the connection changes.
 */
const cropBoxHeight = "clamp(96px, 100dvh - 500px, 220px)";

/** A zero-width space: it gives the size line its height while it has no size to show. */
const lineHeight = String.fromCharCode(0x200b);

/** Props for {@link CropView}. */
export interface CropViewProps {
  readonly canvas: RefObject<HTMLCanvasElement | null>;
  readonly still: StillState;
  /** The app and window the crop was taken of, for the crop's name. */
  readonly pressed: PressedWindow;
  /** While the feedback is being sent, Select again hides (Noah's design on HAL-19384). */
  readonly sending: boolean;
  /** Closes the dialog, keeping the text, for a new selection; without it there's no Select again. */
  readonly onSelectAgain: (() => void) | undefined;
  /** Sends the text alone, for a crop that couldn't be loaded. */
  readonly onSendWithoutScreenshot: () => void;
}

/**
 * The crop, fitted in its box. While the crop loads, the box shows the skeleton fill after 300 ms,
 * so nothing moves when the crop fades in; when it can't be loaded, the box says so. The drawn
 * crop is an image named after the window it came from, so a screen reader reads it
 * (`feedback.crop-text`).
 */
export function CropView(props: CropViewProps) {
  const { canvas, still } = props;
  const selectAgain = props.sending ? undefined : props.onSelectAgain;
  const ready = still.kind === "ready" ? still.still : undefined;
  return (
    <div
      className="order-1 flex shrink-0 items-center justify-center rounded-md bg-surface-subtle"
      style={{ height: cropBoxHeight }}
      aria-busy={still.kind === "loading" || undefined}
      data-feedback-crop=""
    >
      {still.kind === "loading" ? <CropSkeleton /> : null}
      {still.kind === "failed" ? (
        <CropFailed
          onSelectAgain={selectAgain}
          onSendWithoutScreenshot={props.onSendWithoutScreenshot}
        />
      ) : null}
      <canvas
        ref={canvas}
        role={ready === undefined ? undefined : "img"}
        aria-label={
          ready === undefined ? undefined : feedbackWords.cropLabel(pressLine(props.pressed, ""))
        }
        // Fades in over the kit's 120 ms once drawn; a fade is kept under reduced motion too.
        className={ready === undefined ? "hidden" : "transition-opacity starting:opacity-0"}
        style={ready === undefined ? undefined : fittedSize(ready)}
      />
    </div>
  );
}

/** Props for {@link PressLine}. */
export interface PressLineProps {
  readonly still: StillState;
  readonly pressed: PressedWindow;
  /** While the feedback is being sent, Select again hides (Noah's design on HAL-19384). */
  readonly sending: boolean;
  /** Closes the dialog, keeping the text, for a new selection; without it there's no Select again. */
  readonly onSelectAgain: (() => void) | undefined;
}

/**
 * Under the crop: "{App} · {Window title} · {W} × {H}" once the crop is there, keeping its height
 * while it loads, with "Select again" at its right once the crop loaded (`feedback.select-again`).
 * A crop that couldn't be loaded offers Select again in its box instead.
 */
export function PressLine(props: PressLineProps) {
  const { still } = props;
  const ready = still.kind === "ready" ? still.still : undefined;
  const offered = !props.sending && ready !== undefined;
  const selectAgain = offered ? props.onSelectAgain : undefined;
  return (
    // Pulled up to the crop, so the line reads as its caption.
    <div className="order-2 -mt-2 flex min-h-8 items-center justify-between gap-4">
      <p className="min-w-0 truncate font-mono text-caption text-fg-muted" data-feedback-size="">
        {ready === undefined
          ? lineHeight
          : pressLine(props.pressed, sizeLabel({ x: 0, y: 0, ...ready }))}
      </p>
      {selectAgain === undefined ? null : (
        <Button variant="ghost" size="sm" onClick={selectAgain}>
          {feedbackWords.selectAgain}
        </Button>
      )}
    </div>
  );
}

/**
 * The dialog without a screenshot has no crop: only "{App} · {Window title}" of the window the
 * shortcut was pressed in, where the line under the crop would be.
 */
export function PressedOnlyLine({ pressed }: { readonly pressed: PressedWindow }) {
  return (
    <p
      className="order-2 min-w-0 truncate font-mono text-caption text-fg-muted"
      data-feedback-pressed=""
    >
      {pressLine(pressed, "") || lineHeight}
    </p>
  );
}

/** The skeleton fill over the whole box, after 300 ms, breathing three times. */
function CropSkeleton() {
  const shown = useShownAfterWait(true);
  if (!shown) return null;
  return (
    <span
      ref={breathe}
      aria-hidden="true"
      // The skeleton fill of the kit's SkeletonBar; the transparent edge stays in high contrast.
      className="block size-full rounded-md border border-transparent bg-surface-muted"
      data-feedback-crop-skeleton=""
    />
  );
}

/** "Couldn't load the screenshot." with Select again and Send without a screenshot. */
function CropFailed({
  onSelectAgain,
  onSendWithoutScreenshot,
}: {
  readonly onSelectAgain: (() => void) | undefined;
  readonly onSendWithoutScreenshot: () => void;
}) {
  return (
    // Nothing turns red: nothing typed was lost.
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="text-small text-fg-muted">{feedbackWords.cropFailed}</p>
      <div className="flex gap-2">
        {onSelectAgain === undefined ? null : (
          <Button variant="secondary" size="sm" onClick={onSelectAgain}>
            {feedbackWords.selectAgain}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onSendWithoutScreenshot}>
          {feedbackWords.sendWithoutScreenshot}
        </Button>
      </div>
    </div>
  );
}

/**
 * The crop at most at its own size in CSS pixels, and at most its box's size, never stretched. The
 * box's height follows the window, so the browser fits the crop: with its width and height left
 * auto, a canvas keeps the shape of its pixels under both limits.
 */
function fittedSize(crop: StillImage): { maxWidth: string; maxHeight: string } {
  const pixelRatio = window.devicePixelRatio || 1;
  return {
    maxWidth: `min(100%, ${crop.width / pixelRatio}px)`,
    maxHeight: `min(100%, ${crop.height / pixelRatio}px)`,
  };
}
