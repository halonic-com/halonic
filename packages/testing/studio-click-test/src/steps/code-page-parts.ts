import type { TextInFile } from "../place-words.ts";
import { xpathString } from "../screen.ts";
import { searchFiles } from "./files-tree-parts.ts";

const filesWordsFile = "packages/studio/features/files/src/files-words.ts";

/**
 * The words Code's page shows. No words entry point exports these, so `code-page.test.ts` checks
 * each is still in its file.
 */
export const codeWords = {
  /** Code's entry on the rail (`files.rail-entry`). */
  railEntry: { text: "Code", file: "packages/studio/features/files/src/rail-entry.ts" },
  title: { text: "Code", file: filesWordsFile },
  noFileTitle: { text: "No file open", file: filesWordsFile },
  noFileDescription: { text: "Pick a file in the list to open it.", file: filesWordsFile },
  chipsLabel: { text: "Show", file: filesWordsFile },
  allChip: { text: "All", file: filesWordsFile },
  problemsChip: { text: "Problems", file: filesWordsFile },
} as const satisfies Record<string, TextInFile>;

/**
 * The file the step opens, found in the demo by the search for "writer", which shows its row under
 * open folders; `code-page.test.ts` checks the Acme example still holds it.
 */
export const codePageFile = {
  search: "writer",
  path: "hubs/support/agents/writer.agent.yaml",
  name: "writer.agent.yaml",
  folder: "hubs/support/agents",
} as const;

/**
 * Code's list column, by the "Code" title it holds, in the window's list column, where a wide
 * window draws it (`shell.rail-frame`), outside every tab's page. Settings' and the Runs page's
 * columns are list columns too.
 */
const list = `//*[@data-place-list and .//h1[normalize-space()=${xpathString(codeWords.title.text)}]]`;
/** The content pane beside it: Code's page in the active tab; earlier tabs' pages stay mounted but hidden. */
const pane = "//div[@data-tab-page and not(@hidden)]//*[@data-pane='content']";
const chips = `${list}//*[@role='radiogroup' and @aria-label=${xpathString(codeWords.chipsLabel.text)}]`;
const chipNamed = (text: string): string => `.//label[normalize-space()=${xpathString(text)}]`;
const header = `${pane}//header[.//h2[normalize-space()=${xpathString(codePageFile.name)}]]`;

/** Where the parts of Code's page are, as XPaths, each in its list column or its content pane. */
export const codePageParts = {
  list,
  /**
   * Every file tree on screen: the list column's, the page's own and the sidebar's Files view, but
   * none in a hidden tab's page. Code shows exactly one, so one list column.
   */
  trees: "//*[@role='tree'][not(ancestor::div[@data-tab-page and @hidden])]",
  /** The tree's rows in the list column. */
  rows: `${list}//*[@role='tree']//*[@role='treeitem']`,
  /** The "Show" chips with both All and Problems. */
  chips: `${chips}[${chipNamed(codeWords.allChip.text)} and ${chipNamed(codeWords.problemsChip.text)}]`,
  /** The pane while no file is open: its region named by the heading, with the line under it. */
  noFile: `${pane}[@aria-label=${xpathString(codeWords.noFileTitle.text)} and .//*[normalize-space()=${xpathString(codeWords.noFileDescription.text)}]]`,
  search: `${list}//input[@type='search' and @aria-label=${xpathString(searchFiles.text)}]`,
  fileRow: `${list}//*[@role='treeitem' and @data-path=${xpathString(codePageFile.path)}]`,
  /** The file's head in the pane: its name as the level-2 heading, its folder on the line under. */
  header: `${header}[.//p[normalize-space()=${xpathString(codePageFile.folder)}]]`,
  /** The head with the name but without the folder line, for the failure's note. */
  headerWithoutFolder: header,
} as const;
