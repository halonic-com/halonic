import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/** Where the line runs in its box, in px from the box's top left corner. */
export interface StepLineBox {
  readonly left: number;
  readonly top: number;
  readonly height: number;
}

/** The attribute on a step's mark the line runs through; a child row's mark doesn't have it. */
export const stepMarkAttribute = "data-step-mark";

/**
 * Where a line from the centre of the box's first step mark to the centre of its last one runs, or
 * `undefined` with fewer than two marks. The kit's List draws each row in its wide and its narrow
 * layout and hides one, so a mark with no size is left out.
 */
export function stepLineIn(box: HTMLElement): StepLineBox | undefined {
  const marks = [...box.querySelectorAll<HTMLElement>(`[${stepMarkAttribute}]`)]
    .map((mark) => mark.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);
  const first = marks[0];
  const last = marks.at(-1);
  if (first === undefined || last === undefined || marks.length < 2) return undefined;
  const origin = box.getBoundingClientRect();
  const top = first.top + first.height / 2 - origin.top;
  return {
    // A whole pixel, so the 1px line draws as one sharp pixel at 100%: a mark's centre is a pixel
    // edge, and the line from it would straddle two at half strength (Noah on HAL-22150).
    left: Math.floor(first.left + first.width / 2 - origin.left),
    top,
    height: last.top + last.height / 2 - origin.top - top,
  };
}

function sameLine(one: StepLineBox | undefined, other: StepLineBox | undefined): boolean {
  return one?.left === other?.left && one?.top === other?.top && one?.height === other?.height;
}

/**
 * The docked card's steps with a 1px line joining their marks, from the first step to the last
 * (design HAL-20742, `SCREENS.md` section 2; HAL-22134). The marks sit in the kit List's rows,
 * which grow with their text and carry child rows, so the line is measured from the first and the
 * last mark rather than drawn a piece per row, which would run past the last step. It comes after
 * the List, so it lies over the rows' fills, and under the marks, which sit a layer up.
 */
export function StepLine({ children }: { readonly children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<StepLineBox>();
  // After every render, since the rows change with the run; `sameLine` stops the loop.
  useLayoutEffect(() => {
    if (box.current === null) return;
    const next = stepLineIn(box.current);
    setLine((last) => (sameLine(last, next) ? last : next));
  });
  // A row that grows or shrinks without a render, as the card gets narrower, moves the marks too.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const next = stepLineIn(element);
      setLine((last) => (sameLine(last, next) ? last : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="relative">
      {children}
      {line === undefined ? null : (
        <span
          aria-hidden="true"
          data-part="step-line"
          className="pointer-events-none absolute w-px bg-border forced-colors:bg-[CanvasText]"
          style={{ left: line.left, top: line.top, height: line.height }}
        />
      )}
    </div>
  );
}
