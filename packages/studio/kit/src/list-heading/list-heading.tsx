import type { ReactNode, Ref } from "react";

/**
 * `inline` puts the detail after the name ("ACME · WORKSPACE SETTINGS") and moves it onto its own
 * line when the two don't fit; a detail too long even for its own line wraps, and is never cut.
 * `stacked` always puts the name over the detail, for a narrow column. `end` is for a chip, such
 * as a count: the chip stays at the end of the name's line with no "·", and the name wraps rather
 * than be cut (HAL-20958). The name keeps at least 60% of the line; when the chip doesn't fit
 * beside that, it moves to its own line under the name, at the start (HAL-21396).
 */
export type ListHeadingLayout = "inline" | "stacked" | "end";

/**
 * A group heading's colour when the group is a state that asks for something: `warning` for
 * "Needs you", `danger` for "Failed", as the Runs app's groups (HAL-18594 rev 3). Without it the
 * heading is `fg-muted`.
 */
export type ListHeadingTone = "warning" | "danger";

/** The props of `ListHeading`. */
export interface ListHeadingProps {
  /**
   * The group's name, written in sentence case: CSS draws the capitals. It may be cut, except in
   * the `end` layout, where it wraps.
   */
  readonly name: string;
  /** Says which group: "Workspace settings". Never cut. */
  readonly detail?: ReactNode;
  /** Default 2. Use 3 or 4 where the list sits under a panel's own headings. */
  readonly headingLevel?: 2 | 3 | 4;
  /** So a list that isn't a kit List can point `aria-labelledby` at the heading. */
  readonly id?: string;
  readonly layout?: ListHeadingLayout;
  readonly tone?: ListHeadingTone;
  /**
   * For a heading that takes focus from code, as Home's section heading after Try again works
   * (a11y 1.4). With it the heading gets `tabindex="-1"`, so only code can focus it, and the
   * theme draws the focus ring round it, as round every heading that takes focus from code.
   */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * Where the heading's text starts: 16px in, or 12px over a `plain` List's rows, which start
 * there (HAL-19956, `kit.list-plain-edges`).
 */
export type ListHeadingInset = "default" | "plain";

const shared = "pt-4 pb-1 text-label uppercase";

const insetClasses: Record<ListHeadingInset, string> = {
  default: "px-4",
  plain: "px-3",
};

const toneClasses: Record<ListHeadingTone | "none", string> = {
  none: "text-fg-muted",
  warning: "text-warning",
  danger: "text-danger",
};

const layoutClasses: Record<ListHeadingLayout, string> = {
  inline: "flex flex-wrap items-baseline gap-x-1",
  stacked: "flex flex-col gap-0.5",
  end: "flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1",
};

const nameClasses: Record<ListHeadingLayout, string> = {
  inline: "min-w-0 truncate",
  stacked: "min-w-0 truncate",
  // At least 60% of the line, so in a narrow column the chip moves under the name rather than
  // break the name into one-word lines (HAL-21396).
  end: "min-w-[60%] flex-1 wrap-break-word",
};

const detailClasses: Record<ListHeadingLayout, string> = {
  inline: "min-w-0 wrap-break-word",
  stacked: "min-w-0 wrap-break-word",
  end: "shrink-0",
};

/**
 * The heading over a group of rows: a List's `heading`, or a list the kit doesn't draw, such as
 * the shell's Settings nav. A visible "·" is read as a comma: "Acme, Workspace settings".
 *
 * @example
 * <ListHeading name="Acme" detail="Workspace settings" id="settings-acme" layout="stacked" />
 */
export function ListHeading(props: ListHeadingProps) {
  return <InsetListHeading {...props} inset="default" />;
}

/**
 * `ListHeading` at a chosen inset. The List draws its own headings with it, so a `plain` List's
 * line up with its rows. A heading drawn beside a plain List, such as Changes' "Since your last
 * version" when the List drops that group for having no rows, uses it with `inset="plain"`.
 */
export function InsetListHeading({
  name,
  detail,
  headingLevel = 2,
  id,
  layout = "inline",
  tone,
  headingRef,
  inset,
}: ListHeadingProps & { readonly inset: ListHeadingInset }) {
  const Heading = `h${headingLevel}` as const;
  const hasDetail = detail !== undefined && detail !== null && detail !== false && detail !== "";

  return (
    <Heading
      ref={headingRef}
      id={id}
      tabIndex={headingRef === undefined ? undefined : -1}
      className={`${insetClasses[inset]} ${shared} ${toneClasses[tone ?? "none"]} ${layoutClasses[layout]}`}
    >
      <span className={nameClasses[layout]}>{name}</span>
      {hasDetail ? (
        <span className={detailClasses[layout]}>
          {layout === "inline" ? <span aria-hidden="true">· </span> : null}
          <span className="sr-only">, </span>
          {detail}
        </span>
      ) : null}
    </Heading>
  );
}
