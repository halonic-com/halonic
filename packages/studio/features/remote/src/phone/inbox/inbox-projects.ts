import type { InboxItem } from "@halonicjs/ports";
import { markHiddenName } from "@halonicjs/std";
import { inboxWords } from "./inbox-words.ts";

/** The Inbox's project chip: every card, the cards of no project, or one project's, by its ID. */
export type InboxProjectFilter = "all" | "none" | `project:${string}`;

/** One chip of the phone Inbox's project row. */
export interface InboxProjectChip {
  readonly value: InboxProjectFilter;
  readonly label: string;
}

/**
 * The project chips (p02a): All, each project of a waiting card, most cards first, then by name,
 * then No project when a card waits with none. With no project at all there is nothing to filter,
 * so there are none.
 */
export function inboxProjectChips(items: readonly InboxItem[]): readonly InboxProjectChip[] {
  const projects = new Map<string, { name: string; count: number }>();
  for (const item of items) {
    if (item.project === undefined) continue;
    const seen = projects.get(item.project.id);
    projects.set(item.project.id, { name: item.project.name, count: (seen?.count ?? 0) + 1 });
  }
  if (projects.size === 0) return [];
  const named = [...projects.entries()]
    .sort(([, a], [, b]) => b.count - a.count || a.name.localeCompare(b.name))
    .map(
      ([id, { name }]): InboxProjectChip => ({
        value: `project:${id}`,
        label: markHiddenName(name),
      }),
    );
  const unfiled = items.some((item) => item.project === undefined);
  return [
    { value: "all", label: inboxWords.allProjects },
    ...named,
    ...(unfiled ? [{ value: "none" as const, label: inboxWords.noProject }] : []),
  ];
}

/** The filter as the chips can show it: one whose project no longer waits is All again. */
export function shownProjectFilter(
  filter: InboxProjectFilter,
  chips: readonly InboxProjectChip[],
): InboxProjectFilter {
  return chips.some((chip) => chip.value === filter) ? filter : "all";
}

/** The cards the filter keeps, in their order. */
export function filteredByProject(
  items: readonly InboxItem[],
  filter: InboxProjectFilter,
): readonly InboxItem[] {
  if (filter === "all") return items;
  if (filter === "none") return items.filter((item) => item.project === undefined);
  return items.filter((item) => `project:${item.project?.id}` === filter);
}
