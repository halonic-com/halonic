import type { ReactNode } from "react";

/** The props of `ListColumnHeader`. */
export interface ListColumnHeaderProps {
  /** The column's name: "Inbox", "Runs". Cut with an ellipsis. */
  readonly title: string;
  /** A muted note beside the title, such as "2 running". Never cut. */
  readonly detail?: ReactNode | undefined;
  /** What the column offers, at the end of the bar: a button, a ⋮ menu. Never shrunk. */
  readonly actions?: ReactNode | undefined;
  /** One muted line under the bar, such as today's summary. It wraps rather than be cut. */
  readonly line?: ReactNode | undefined;
  /** 1 by default. Use 2 where the page beside the column has the `h1`. */
  readonly headingLevel?: 1 | 2 | undefined;
  /** So the list under it can point `aria-labelledby` at the heading. */
  readonly id?: string | undefined;
}

/** What React draws nothing for: these leave the detail, the actions and the line out. */
function isShown(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/**
 * The header over a list column, the same in every place (`kit.list-column-header`, HAL-22137):
 * the title in `text-list-title` in a 64px bar with 20px at its sides, a muted detail beside it,
 * the column's actions at the end, and an optional muted line under the bar. No line or shadow
 * under it: the list starts right below. It spans the column's whole width, so a column with
 * padding of its own pulls it out to the edges; the title then sits 20px in, in every place.
 * Not `ListHeading`, which names a group of rows.
 *
 * @example
 * <ListColumnHeader
 *   title="Runs"
 *   detail="2 running"
 *   line="Today: 14 runs · $1.20"
 *   actions={<Button variant="ghost" round icon={<MoreIcon />} label="More" onClick={openMenu} />}
 * />
 */
export function ListColumnHeader({
  title,
  detail,
  actions,
  line,
  headingLevel = 1,
  id,
}: ListColumnHeaderProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <header className="shrink-0">
      <div className="flex h-16 items-center gap-2 px-5">
        <Heading id={id} className="flex min-w-0 flex-1 items-baseline gap-2 text-list-title">
          <span className="min-w-0 truncate">
            <bdi>{title}</bdi>
          </span>
          {isShown(detail) ? (
            <span className="shrink-0 text-body text-fg-muted">
              {/* Read as "Runs, 2 running", as a ListHeading's detail. */}
              <span className="sr-only">, </span>
              {detail}
            </span>
          ) : null}
        </Heading>
        {isShown(actions) ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {isShown(line) ? (
        // 8px up, so the line sits 10px under the title rather than 18px under it. No space below:
        // the column sets the gap to what comes next, as it does under the bar.
        <p className="-mt-2 flex flex-wrap items-center gap-x-2 px-5 text-body text-fg-muted">
          {line}
        </p>
      ) : null}
    </header>
  );
}
