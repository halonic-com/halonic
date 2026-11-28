// The chips over Code's file tree (`files.code-list-chips`, `files.code-list-changed-chip`): which
// files the tree lists. Kept out of the view, so the rule is tested without drawing the tree.

import type { FilesListing } from "../files-host.ts";

/** What the tree lists: every file, only the files with a problem, or only those with changes to review. */
export type TreeFilter = "all" | "problems" | "changed";

/** Whether the file at `path` has an error or a warning in the listing's marks. */
function hasProblem(listing: FilesListing, path: string): boolean {
  const marks = listing.marks.get(path);
  return (marks?.errors ?? 0) > 0 || (marks?.warnings ?? 0) > 0;
}

/**
 * The listing the tree draws for a filter: the whole listing for "all", for "problems" only the
 * files with an error or a warning, and for "changed" only the files in `changed`. The files keep
 * their marks, so their folders add them up as before. The same listing comes back for "all", so
 * the tree isn't built again.
 */
export function filteredListing(
  listing: FilesListing,
  filter: TreeFilter,
  changed: ReadonlySet<string> = new Set(),
): FilesListing {
  if (filter === "all") return listing;
  const keeps =
    filter === "problems"
      ? (path: string) => hasProblem(listing, path)
      : (path: string) => changed.has(path);
  return { ...listing, paths: listing.paths.filter(keeps) };
}
