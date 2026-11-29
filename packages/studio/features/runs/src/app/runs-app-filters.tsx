import { Button, FilterChips, SearchField } from "@halonicjs/studio-kit";
import { type KeyboardEvent, type Ref, type RefObject, useEffect, useRef, useState } from "react";
import {
  type AppFilters,
  type AppStatus,
  appFilterWords,
  appStatusCounts,
  type NoMatch,
  runPlaces,
} from "./app-filters.ts";
import { appListWords } from "./app-run.ts";
import type { AllRunsRow } from "./source-rows.ts";

/** The attribute of the list column the head sticks in and watches scroll. */
export const listScrollAttribute = "data-list-scroll";

/** Props for {@link RunsAppFilters}. */
export interface RunsAppFiltersProps {
  /** Every run, for the chips' counts and the places. */
  readonly rows: readonly AllRunsRow[];
  readonly filters: AppFilters;
  readonly onChange: (filters: AppFilters) => void;
  /** The text filter, which **Clear filters** focuses. */
  readonly textRef: Ref<HTMLInputElement>;
  /** The ground of the column the head sits in; `surface` by default. */
  readonly ground?: FiltersGround;
}

/**
 * The ground of the column the filters' head sits in: the page's own list column is on `surface`,
 * the window's on the frame's colour (`app-frame`). The head takes it, so rows scroll under an
 * opaque head and no block of another colour shows (design check HAL-21867).
 */
export type FiltersGround = "surface" | "frame";

/** Each ground's background class. */
const groundClass: Record<FiltersGround, string> = {
  surface: "bg-surface",
  frame: "bg-app-frame",
};

/**
 * The text filter's block, which sticks at every width: 8px above and below the field, 24px at
 * the sides so the field starts under the "R" of Runs, and 16px under the summary line (Noah's
 * values on HAL-21424). Its ground is the column's own (`FiltersGround`).
 */
const textBlockClass = "sticky top-0 z-(--layer-sticky) -mx-2 -mt-1 px-6 py-2";

/**
 * The chips' block: 8px under the text filter's block and 12px under its last line. It sticks
 * under the text filter's 56px block only while the column is 304px or wider; narrower, its chips
 * take a line each and it scrolls with the list. Its z-index comes only with sticking: a scrolling
 * block that kept it would paint over the text filter's (HAL-21441).
 */
const chipsBlockClass =
  "-mx-2 -mt-3 -mb-3 px-6 pt-2 pb-3 @min-[19rem]:sticky @min-[19rem]:top-14 @min-[19rem]:z-(--layer-sticky)";

/**
 * The head of the Runs app's list column (`runs.app-filters`, design D2 option A, as Noah drew
 * it): the text filter, then the status chips, one choice, with counts on Needs you and Running,
 * and the place chip while the runs run in more than one place, all in one wrapping row. A
 * hairline goes under the lowest block that sticks once rows pass under it. Esc in the text
 * filter clears it. The two blocks are the list's own children, so they stick in the column.
 */
export function RunsAppFilters(props: RunsAppFiltersProps) {
  const { rows, filters, onChange, textRef, ground = "surface" } = props;
  const counts = appStatusCounts(rows, filters);
  const places = runPlaces(rows);
  const textBlock = useRef<HTMLDivElement>(null);
  const chipsBlock = useRef<HTMLDivElement>(null);
  const line = useHairline(textBlock, chipsBlock);
  const clearOnEscape = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape" || filters.text === "") return;
    // The Esc that clears the text mustn't also close what the page sits in.
    event.stopPropagation();
    onChange({ ...filters, text: "" });
  };
  return (
    <>
      <div
        ref={textBlock}
        data-part="runs-filter-text"
        className={`${textBlockClass} ${groundClass[ground]} ${line === "text" ? "border-b border-border" : ""}`}
      >
        <SearchField
          ref={textRef}
          label={appFilterWords.text}
          value={filters.text}
          onChange={(event) => onChange({ ...filters, text: event.target.value })}
          onKeyDown={clearOnEscape}
        />
      </div>
      <div
        ref={chipsBlock}
        data-part="runs-filter-chips"
        className={`${chipsBlockClass} ${groundClass[ground]} ${line === "chips" ? "border-b border-border" : ""}`}
      >
        {/* `*:contents` lets the two rows' chips flow in this one wrapping row (frames D2-1). */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-4 *:contents">
          <FilterChips
            label={appFilterWords.status}
            flush
            options={[
              chip("all"),
              chip("needs-you", counts.needsYou),
              chip("failed"),
              chip("running", counts.running),
            ]}
            value={filters.status}
            onChange={(status) => onChange({ ...filters, status })}
          />
          {places.length < 2 ? null : (
            <FilterChips
              label={appFilterWords.places}
              flush
              pickers={[
                {
                  label: appFilterWords.place,
                  all: appFilterWords.everywhere,
                  options: places.map((place) => ({ value: place.id, label: place.name })),
                  value: filters.place,
                  onChange: (place) => onChange({ ...filters, place }),
                },
              ]}
            />
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Which block draws the hairline: none at rest, and once the list has scrolled the text block to
 * the column's top, so rows pass under the head, the chips' block while it sticks too, else the
 * text block. The state lives with the head, so a column drawn again, after Back to Runs, starts
 * without it.
 */
function useHairline(
  textBlock: RefObject<HTMLDivElement | null>,
  chipsBlock: RefObject<HTMLDivElement | null>,
): "text" | "chips" | undefined {
  const [line, setLine] = useState<"text" | "chips" | undefined>(undefined);
  useEffect(() => {
    const root = textBlock.current?.closest<HTMLElement>(`[${listScrollAttribute}]`);
    if (root === null || root === undefined) return;
    const update = () => {
      const text = textBlock.current;
      if (text === null) return;
      const stuck =
        root.scrollTop > 0 && text.getBoundingClientRect().top <= root.getBoundingClientRect().top;
      if (!stuck) return setLine(undefined);
      const chips = chipsBlock.current;
      setLine(chips !== null && getComputedStyle(chips).position === "sticky" ? "chips" : "text");
    };
    root.addEventListener("scroll", update, { passive: true });
    return () => root.removeEventListener("scroll", update);
  }, [textBlock, chipsBlock]);
  return line;
}

/** A status chip of the kit's one-of row: its value, its words and its count. */
interface StatusChip {
  readonly value: AppStatus;
  readonly label: string;
  readonly count?: { readonly value: number; readonly name: string };
}

/** A status chip, with its count while it has any, spoken as runs: "Needs you, 1 run". */
function chip(value: AppStatus, count = 0): StatusChip {
  const label = appFilterWords.statusChips[value];
  return count === 0
    ? { value, label }
    : { value, label, count: { value: count, name: appListWords.runs(count) } };
}

/**
 * The list column's line in place of the rows when the filters leave none, starting where the
 * rows' text starts, with **Clear filters** when it helps.
 */
export function NoMatchLine({
  noMatch,
  onClear,
}: {
  readonly noMatch: NoMatch;
  readonly onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 px-4">
      <p className="text-body text-fg-muted">{noMatch.line}</p>
      {noMatch.clear ? (
        <Button variant="secondary" size="sm" onClick={onClear}>
          {appFilterWords.clear}
        </Button>
      ) : null}
    </div>
  );
}
