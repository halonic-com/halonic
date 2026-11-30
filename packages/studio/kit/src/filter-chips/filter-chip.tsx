import type { ReactNode } from "react";
import { TickIcon } from "../icons/tick-icon.tsx";
import type { MenuTriggerProps } from "../menu/menu.tsx";
import { StatusChip } from "../status-chip/status-chip.tsx";

/** The count on a chip: the number it shows, its tone, and what the number means in words. */
export interface FilterCount {
  readonly value: number;
  /** `danger` when it counts problems; `accent` by default. */
  readonly tone?: "accent" | "danger";
  /** Read after the chip's label: "1 problem" makes "Connectors, 1 problem". */
  readonly name: string;
}

/**
 * 32px, the new design's chip (HAL-20675), with a 48px hit area on a phone or a touch screen. The
 * label is 14px at 600 in both states, so its words don't widen when it turns on. The row's 16px
 * between wrapped lines keeps two lines' hit areas apart.
 */
export const chipSize =
  "relative inline-flex min-h-control-md items-center gap-1 text-body font-semibold phone:hit-touch touch:hit-touch";

/** The pill. A press shows the hover fill at once; neither applies while unavailable. */
export const box = "rounded-full border transition-colors focus-ring";

/**
 * Off: no fill, the divider's `border` edge and `fg-muted` text. With more contrast the theme
 * raises `border` to 3:1, so the edge holds there too.
 */
export const boxOff =
  "border-border not-aria-disabled:hover:bg-surface-subtle not-aria-disabled:active:bg-surface-subtle";

/**
 * On: `accent-soft` with `accent-text` and a 12px check before the label, 8px in, so on and off
 * differ in shape too (23 A11; the new design has no check, but the kit keeps it for that). Its
 * edge is transparent: in its own colour with more contrast, and `CanvasText` in forced colours.
 */
export const boxOn = "border-transparent bg-accent-soft contrast-more:border-accent-text";

/** A 12px box for the check, a leading mark or a trailing icon. Decoration, so it isn't read. */
const markBox = "inline-grid size-3 shrink-0 place-items-center";

/** The props of `FilterChip`. */
export interface FilterChipProps {
  /** The chip's words: "All", "acme", "+2". They end in an ellipsis at 160px. */
  readonly label: string;
  /**
   * Its name for screen readers when the words alone don't say enough: "All projects" for "All".
   * A count's name is read after it: "All projects, 7 waiting".
   */
  readonly name?: string;
  /**
   * On or off, for a chip that toggles: the chip gets `aria-pressed` and, when on, the on look.
   * Leave it out for a chip that opens a menu: that one always has the off look.
   */
  readonly pressed?: boolean;
  readonly onClick?: () => void;
  /**
   * A mark before the words that says what the chip stands for: a project's 8px colour dot. It
   * sits in a 12px box and isn't read.
   */
  readonly leading?: ReactNode;
  /**
   * A 12px icon after the words: the × on a picked chip that a press takes off. With one, the on
   * chip has no check, since the icon already makes on and off differ in shape (23 A11).
   */
  readonly trailing?: ReactNode;
  /** A count after the words, as on a one-of chip (`kit.filter-chip-count`). */
  readonly count?: FilterCount;
  /**
   * In a row that doesn't wrap, the chip may get narrower than its words, which then end in the
   * ellipsis sooner. Off by default: the chip keeps its width.
   */
  readonly narrows?: boolean;
  /** The trigger props a `Menu` hands out, for a chip that opens that menu: Inbox's "+2". */
  readonly menu?: MenuTriggerProps;
}

/**
 * One chip of a filter row, as `FilterChips` draws it (`kit.filter-chip`), for a row a feature
 * lays out itself because it needs more than `FilterChips` gives: the Inbox's project line, which
 * stays on one line and puts the projects that don't fit behind "+2". Use `FilterChips` wherever
 * its rows do the job.
 *
 * @example
 * <FilterChip label="acme" pressed={picked} leading={<ProjectDot />} onClick={pick} />
 * <Menu trigger={(props) => <FilterChip label="+2" name="2 more projects" menu={props} />} entries={entries} />
 */
export function FilterChip(props: FilterChipProps) {
  const on = props.pressed === true;
  const check = on && props.trailing === undefined;
  const look = [
    chipSize,
    box,
    on ? `${boxOn} text-accent-text` : `${boxOff} text-fg-muted`,
    check ? "pl-2" : "pl-3",
    props.trailing === undefined ? "pr-3" : "pr-2",
    props.narrows === true ? "min-w-0" : "shrink-0",
  ].join(" ");
  // A name replaces what the button holds, the count's name too, so the count's name goes into it.
  const name =
    props.name === undefined || props.count === undefined
      ? props.name
      : `${props.name}, ${props.count.name}`;
  return (
    // A count's soft fill is see-through, so on the on chip's accent-soft or the hover fill it
    // takes the opaque over-surface fill, as it does on a one-of chip.
    <button
      type="button"
      {...props.menu}
      aria-label={name}
      aria-pressed={props.pressed}
      data-fill={on ? "muted" : undefined}
      data-hover-fill={on ? undefined : "muted"}
      className={look}
      onClick={props.onClick}
    >
      {check ? <ChipCheck /> : null}
      {props.leading === undefined ? null : (
        <span aria-hidden="true" className={markBox}>
          {props.leading}
        </span>
      )}
      <span className="min-w-0 max-w-40 truncate">{props.label}</span>
      {props.count === undefined ? null : <ChipCount count={props.count} />}
      {props.trailing === undefined ? null : (
        <span aria-hidden="true" className={`${markBox} *:size-full`}>
          {props.trailing}
        </span>
      )}
    </button>
  );
}

/** The kit's count chip, its number hidden from screen readers, who hear its name instead. */
export function ChipCount({ count }: { readonly count: FilterCount }) {
  return (
    <StatusChip tone={count.tone ?? "accent"} shape="count" name={count.name}>
      {count.value}
    </StatusChip>
  );
}

/** The on chip's 12px check before its label. Decoration: the role carries the state. */
export function ChipCheck() {
  return (
    <span aria-hidden="true" className={`${markBox} *:size-full`}>
      <TickIcon />
    </span>
  );
}
