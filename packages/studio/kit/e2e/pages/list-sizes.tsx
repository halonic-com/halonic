import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { List } from "../../src/list/list.tsx";
import type { ListRow } from "../../src/list/list-props.ts";
import { ListHeading } from "../../src/list-heading/list-heading.tsx";

/**
 * The kit's real `plain` List rows without an avatar and `ListHeading`'s `end` layout, for a
 * browser to measure (HAL-21426):
 *
 * - a plain List whose rows have an icon, the last one without a meta line, and one whose rows
 *   have nothing before the title, as the Changes list draws its history (`kit.plain-row-size`);
 * - the same two Lists while they load, with an icon block in the skeleton rows and without;
 * - a heading with a count chip at its end, as Changes draws "Since your last version", in a
 *   column the test makes wider and narrower (`kit.list-heading`).
 */
const versions: readonly (readonly [string, string, string | undefined])[] = [
  ["tidy", "Tidy the welcome email", "Version 12 · Sorter"],
  ["tone", "Change the reply's tone", "Version 11 · Writer"],
  ["first", "First version", undefined],
];

function rowsWith(icon: boolean): readonly ListRow[] {
  return versions.map(([id, title, meta]) => ({
    id,
    title,
    ...(meta === undefined ? {} : { meta }),
    ...(icon ? { icon: <ClockIcon /> } : {}),
  }));
}

/** A 20px icon, drawn here so the page needs nothing but the kit's parts. */
function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="size-icon-md"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 2.5" />
    </svg>
  );
}

/** The chip Changes puts at the end of its heading: the group's count. */
const countChip = (
  <span className="rounded-full border border-border px-2 text-small normal-case text-fg-muted">
    3 items
  </span>
);

function Page() {
  return (
    <main className="flex min-h-dvh flex-col gap-6 bg-surface p-6 text-fg">
      <h1 className="text-title">List sizes</h1>
      <section data-case="icon" className="w-96">
        <List label="History, with icons" rows={rowsWith(true)} onOpen={() => undefined} plain />
      </section>
      <section data-case="bare" className="w-96">
        <List label="History, no icons" rows={rowsWith(false)} onOpen={() => undefined} plain />
      </section>
      <section data-case="loading-icon" className="w-96">
        <List
          label="History on its way, with icons"
          rows={[]}
          loading
          loadingLabel="Loading the history"
          skeleton={{ leading: "icon" }}
          plain
        />
      </section>
      <section data-case="loading-bare" className="w-96">
        <List
          label="History on its way, no icons"
          rows={[]}
          loading
          loadingLabel="Loading the history"
          plain
        />
      </section>
      <section data-case="heading" className="w-96">
        <ListHeading name="Since your last version" detail={countChip} layout="end" />
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The page needs its #root element (list-sizes.html).");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
