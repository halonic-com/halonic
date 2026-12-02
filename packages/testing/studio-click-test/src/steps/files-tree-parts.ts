import type { TextInFile } from "../place-words.ts";
import { xpathString } from "../screen.ts";

const filesWordsFile = "packages/studio/features/files/src/files-words.ts";
const switchFile = "packages/studio/shell/src/sidebar/sidebar-views.tsx";

/**
 * The words the file tree's steps look for. No words entry point exports these, so
 * `files-tree.test.ts` checks each is still in its file.
 */
export const filesTreeWords = {
  /** The file tree's name, `filesWords.treeLabel`. */
  tree: { text: "Files", file: filesWordsFile },
  /** The title over Code's list column, `filesWords.codeTitle`. */
  codeTitle: { text: "Code", file: filesWordsFile },
  /** The sidebar's switch, which shows only for a sidebar view and Files adds none any more. */
  sidebarSwitch: { text: "Sidebar view", file: switchFile },
} as const satisfies Record<string, TextInFile>;

/** The search field's name above the file tree, `filesWords.search`. */
export const searchFiles: TextInFile = { text: "Search files", file: filesWordsFile };

/**
 * The count under the search field, as `filesWords.searchCount` writes it; `files-tree.test.ts`
 * checks the words file still holds the same line.
 */
export function countWords(count: number): string {
  return count === 1 ? "1 file" : `${count} files`;
}

/**
 * The sidebar's Studio | Files switch, the kit's tab list by its name, which no rail entry shows
 * now that Code's list column is the one way to the tree (`shell.sidebar-switch`).
 */
export const sidebarSwitchList = `//*[@role='tablist' and @aria-label=${xpathString(filesTreeWords.sidebarSwitch.text)}]`;

/**
 * Code's list column, by the "Code" title it holds, in the window's list column, where a wide
 * window draws it (`shell.rail-frame`). Every part is looked for under it: a page in a tab behind
 * may hold a tree of its own, hidden. The title is read with `normalize-space(.)`, so the name a
 * part clicks, such as a row's, is the first `normalize-space()` in its XPath.
 */
export const codeListColumn = `//*[@data-place-list and .//h1[normalize-space(.)=${xpathString(filesTreeWords.codeTitle.text)}]]`;

const tree = `${codeListColumn}//*[@role='tree' and @aria-label=${xpathString(filesTreeWords.tree.text)}]`;
/** A file's row: a folder's says whether it is open, a file's doesn't (`files-tree.tsx`). */
const fileRows = `${tree}//*[@role='treeitem' and not(@aria-expanded)]`;
const search = `${codeListColumn}//input[@type='search' and @aria-label=${xpathString(searchFiles.text)}]`;
/** The status region right under the field (`tree-search-status.tsx`), which stays in the page. */
const status = `${search}/following::*[@role='status'][1]`;
const capitals = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Where the parts of Code's file tree are, as XPaths, each under {@link codeListColumn}. */
export const filesTreeParts = {
  /** The tree itself, whose padding keeps the rows 10px inside the column. */
  tree,
  /** Every row the tree shows, folders and files. */
  rows: `${tree}//*[@role='treeitem']`,
  fileRows,
  /** The file rows with `text` in their path, whatever the case, as the search matches them. */
  fileRowsHolding: (text: string): string => {
    const path = `translate(@data-path, '${capitals}', '${capitals.toLowerCase()}')`;
    return `${fileRows}[contains(${path}, ${xpathString(text.toLowerCase())})]`;
  },
  /** The first row at a level of the tree, 1 for the top. */
  rowAtLevel: (level: number): string =>
    `(${tree}//*[@role='treeitem' and @aria-level='${level}'])[1]`,
  search,
  /** Each line the status region shows: the count, or the two lines when no file matches. */
  statusLines: `${status}//p`,
  /** The count line when it reads the words for `count` files. */
  countLine: (count: number): string =>
    `${status}//p[normalize-space()=${xpathString(countWords(count))}]`,
} as const;
