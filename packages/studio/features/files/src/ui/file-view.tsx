import { type CodeEditor, languageFor, openCodeEditor } from "@halonicjs/studio-code-editor";
import { Callout, useToastStore, useWriteClipboard } from "@halonicjs/studio-kit";
import { errorReasonFor, type ItemViewProps } from "@halonicjs/studio-shell";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { codePageItem } from "../code-page.ts";
import { copyPath } from "../copy-path.ts";
import { fileAsItem } from "../file-as-item.ts";
import { fileItem, fileName } from "../file-item.ts";
import type { FileMenuActions } from "../file-menu.ts";
import { sizeOf, textKindOf } from "../file-size.ts";
import {
  type CompareChoice,
  type FileIssue,
  FilesHostService,
  type OutsideChange,
} from "../files-host.ts";
import { filesWords } from "../files-words.ts";
import { takeFocusOnOpen } from "../focus-on-open.ts";
import { takeOpenAtLineRequests } from "../open-at-line.ts";
import {
  causedElsewhere,
  type Elsewhere,
  problemsElsewhere,
  withNewSince,
} from "../problems-elsewhere.ts";
import { removeFile } from "../remove-file.ts";
import { askRename } from "../rename-request.ts";
import { showInCode } from "../show-in-code.ts";
import { subscribeTrashed, type Trashed, trashedFile } from "../trash.ts";
import { CompareView } from "./compare-view.tsx";
import { FileHeader } from "./file-header.tsx";
import { followFileText } from "./follow-file-text.ts";
import { goToFiles, type Loaded, LoadNotice } from "./load-notice.tsx";
import { OutsideStrip } from "./outside-strip.tsx";
import { ProblemsPanel } from "./problems-panel.tsx";
import { TrashedStrip } from "./trashed-strip.tsx";
import { useFileGone } from "./use-file-gone.ts";
import { useFileReview } from "./use-file-review.tsx";

/** How long after the last change the problems are checked again, in milliseconds. */
export const recheckDelayMs = 300;

const noElsewhere: Elsewhere = { count: 0, firstFile: undefined };

/** The language's name as the editor's label says it. */
const languageNames = { yaml: "YAML", markdown: "Markdown", plain: "text" } as const;

/** What a file's text shows as: the editor, the editor read-only, or a note that it isn't text. */
function loadedOf(text: string | null): Loaded {
  if (text === null) return { kind: "missing" };
  const kind = textKindOf(text);
  if (kind === "not-text") return { kind: "not-text", size: sizeOf(text) };
  return { kind: "ready", text, readOnly: kind === "large" };
}

/** The strip that shows above the editor: only the first of those that apply. */
function stripShown(applies: {
  readonly unreadable: boolean;
  readonly trashed: boolean;
  readonly outside: boolean;
}): "unreadable" | "trash" | "outside" | undefined {
  if (applies.unreadable) return "unreadable";
  if (applies.trashed) return "trash";
  return applies.outside ? "outside" : undefined;
}

/** Code's list column, beside a file in Code's pane: it takes the file's Rename and Go to Files. */
export interface BesideList {
  /** Edits the file's name in its row in the list column. */
  rename(path: string): void;
  /** Moves the focus to the list column's tree. */
  focusTree(): void;
}

/** What {@link FileView} gets: an item's view props, and in Code's pane the list beside it. */
export interface FileViewProps extends ItemViewProps {
  /**
   * Code's list column, when the file shows in Code's content pane (`files.code-page`). Rename, F2
   * and Go to Files then go to it, and the file takes no request to open at a line, which is
   * meant for the file's own tab.
   */
  readonly list?: BesideList;
}

/** Where a file's Rename and Go to Files lead. */
interface TreeWays {
  rename(): void;
  goToFiles(): void;
}

/**
 * Code's list column beside a file in Code's pane. A file in its own tab opens Code's page in the
 * tab, whose list column takes the file's Rename and shows the file's row for Go to Files.
 */
function treeWays(path: string, context: ItemViewProps["context"], list?: BesideList): TreeWays {
  if (list !== undefined) return { rename: () => list.rename(path), goToFiles: list.focusTree };
  const openItem = context.openItem;
  if (openItem === undefined) return { rename: () => askRename(path), goToFiles };
  return {
    rename: () => {
      askRename(path);
      openItem(codePageItem);
    },
    goToFiles: () => void showInCode(openItem, path),
  };
}

/**
 * A file in its tab: the file's name over the code editor. Typing goes straight to the
 * workspace's files, which save a moment later, so the tab has no Save button and no unsaved dot
 * (requirement `files.ui.file-tab`).
 */
export function FileView({ item, context, list }: FileViewProps) {
  const host = context.services.get(FilesHostService);
  const toasts = useToastStore();
  const writeClipboard = useWriteClipboard();
  const path = item.id;
  // In Code's pane the file leaves line requests to its own tab (`files.code-page`).
  const inPane = list !== undefined;
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const parent = useRef<HTMLDivElement>(null);
  // Bumped when Compare changed the file, so the text is read again.
  const [round, setRound] = useState(0);
  const [comparing, setComparing] = useState(false);
  // Why a choice made in the strip couldn't be saved; Compare opens with it.
  const [failure, setFailure] = useState<string | undefined>();
  // Set when the user chose in the strip or in Compare: the reopened editor takes focus.
  const refocus = useRef(false);
  // Set when the file came back (an Undo, or a restore elsewhere): the reopened editor takes the
  // focus only if it fell to the page. The tree's restored row, or a field the person is typing
  // in, keeps it (HAL-21146).
  const refocusIfLost = useRef(false);
  // The last text the tab held, so the editor can open again greyed when the file goes to the trash.
  const lastText = useRef<string | undefined>(undefined);
  // The way to put the file back, while a delete in this window has it in the trash.
  const trash: Trashed | undefined = useSyncExternalStore(subscribeTrashed, () =>
    trashedFile(path),
  );
  // The choice just made, said in a line above the editor until the next edit.
  const [settled, setSettled] = useState<CompareChoice | undefined>();
  const [outside, setOutside] = useState<OutsideChange | undefined>(() => host.outside().get(path));

  const editorRef = useRef<CodeEditor | undefined>(undefined);
  // The editor is made once for a file, so it reads the announcer through a ref, not a dependency.
  const announcer = useRef(context.announcer);
  announcer.current = context.announcer;
  const [problems, setProblems] = useState<readonly FileIssue[]>([]);
  const problemsRef = useRef<readonly FileIssue[]>([]);
  const [elsewhere, setElsewhere] = useState<Elsewhere>(noElsewhere);
  // The line where a YAML file stopped being valid YAML, from the same check as the problems.
  const [syntaxLine, setSyntaxLine] = useState<number | null>(null);
  // Counts the changes this tab's editor makes. A check compares the count at its start with the
  // count at the last check that was used: a problem that shows up in another file without an edit
  // in between did not come from this tab.
  const edits = useRef(0);
  const [reveal, setReveal] = useState<{ line: number; round: number } | undefined>();
  const title = useRef<HTMLHeadingElement>(null);
  const review = useFileReview({
    services: context.services,
    path,
    editor: editorRef,
    toasts,
    onCompare: () => setComparing(true),
    title,
  });

  // The problems are checked when the tab opens and again a moment after the files change, so
  // typing never waits for the check. The first check is what other files looked like before
  // this tab's changes; later ones are compared with it. A check that follows no edit here moves
  // that baseline on, so another file's change is never blamed on this tab. The same check
  // finds out whether a YAML file can still be read: the strip is said once, politely, when the
  // file turns unreadable, not again while it stays so, and not for a file that opens that way.
  useEffect(() => {
    let stopped = false;
    // Whether the last check could read the file; unset before the first check.
    let readable: boolean | undefined;
    const sayIfTurnedUnreadable = (line: number | null) => {
      if (line !== null && readable === true) {
        announcer.current.announce(filesWords.cantBeRead(fileName(path), line));
      }
      readable = line === null;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let before: ReadonlyMap<string, number> | undefined;
    let last: ReadonlyMap<string, number> = new Map();
    let newest = 0;
    let editsAtLast = edits.current;
    problemsRef.current = [];
    setProblems([]);
    setElsewhere(noElsewhere);
    setSyntaxLine(null);
    const check = () => {
      const turn = ++newest;
      // Read at the start: an edit made while the check runs belongs to the next check.
      const editsAtStart = edits.current;
      Promise.all([host.problems(), host.yamlSyntaxLine(path).catch(() => null)]).then(
        ([all, line]) => {
          if (stopped || turn !== newest) return;
          setSyntaxLine(line);
          sayIfTurnedUnreadable(line);
          const now = problemsElsewhere(path, all);
          if (before === undefined) before = now;
          else if (editsAtStart === editsAtLast) before = withNewSince(before, last, now);
          last = now;
          editsAtLast = editsAtStart;
          const own = all.filter((issue) => issue.file === path);
          problemsRef.current = own;
          setProblems(own);
          setElsewhere(causedElsewhere(path, before, all));
          editorRef.current?.setProblems(own);
        },
        () => {},
      );
    };
    check();
    const unsubscribe = host.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(check, recheckDelayMs);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [host, path]);

  useEffect(() => {
    setOutside(host.outside().get(path));
    return host.subscribe(() => setOutside(host.outside().get(path)));
  }, [host, path]);

  useEffect(() => {
    let stopped = false;
    setLoaded({ kind: "loading" });
    host.read(path).then(
      (text) => {
        if (stopped) return;
        lastText.current = text ?? undefined;
        setLoaded(loadedOf(text));
      },
      (error: unknown) => {
        if (stopped) return;
        // Only a kinded error's own sentence shows; anything else says Halonic can't explain it (F13).
        setLoaded({ kind: "error", reason: errorReasonFor(error) });
      },
    );
    return () => {
      stopped = true;
    };
  }, [host, path, round]);

  const ready = loaded.kind === "ready";
  const gone = useFileGone(host, path, ready, trash !== undefined, () => {
    // Back (Undo, or a restore elsewhere): the editor opens again on what the file holds now.
    refocusIfLost.current = true;
    reload();
  });

  // Read-only from the moment the file goes to the trash, before any read has said it is gone.
  const trashedHere = ready && trash !== undefined;
  const missing = loaded.kind === "missing" || (ready && gone && trash === undefined);
  const editing = ready && !comparing && !missing;
  // One strip at a time above the editor, by what the user can still do: can't be read, trash,
  // changed or deleted outside (design-ahead states DA6).
  const strip = stripShown({
    unreadable: editing && syntaxLine !== null,
    trashed: trashedHere,
    outside: outside !== undefined && !comparing,
  });
  useEffect(() => {
    const container = parent.current;
    if (!editing || container === null) return;
    // The editor starts from this text. Later changes the editor didn't make (the workspace's
    // Undo, a rename, another feature) come through the host and are loaded below.
    const text = lastText.current ?? (loaded.kind === "ready" ? loaded.text : "");
    const readOnly = trashedHere || (loaded.kind === "ready" && loaded.readOnly);
    let editor: CodeEditor | undefined;
    let stopped = false;
    const follow = (made: CodeEditor) =>
      followFileText({ host, path, editor: made, edits, loaded: (t) => (lastText.current = t) });
    let unsubscribe = () => {};
    let stopLines = () => {};
    void openCodeEditor({
      parent: container,
      text,
      language: languageFor(path),
      label: filesWords.editorLabel(fileName(path), languageNames[languageFor(path)]),
      readOnly,
      onChange: (next) => {
        lastText.current = next;
        edits.current += 1;
        setSettled(undefined);
        host.edit(path, next);
      },
      onProblemJump: (problem) =>
        announcer.current.announce(
          filesWords.problemRead(problem.severity, problem.line, problem.message),
        ),
      onProblemMarkClick: (line) => setReveal((was) => ({ line, round: (was?.round ?? 0) + 1 })),
      review: review.actions,
    }).then((made) => {
      if (stopped) made.destroy();
      else {
        editor = made;
        editorRef.current = made;
        made.setProblems(problemsRef.current);
        made.setReviewParts(review.parts());
        unsubscribe = follow(made);
        // A broken file's row opens the file with the cursor on its first problem (C348).
        if (!inPane) stopLines = takeOpenAtLineRequests(path, (line) => made.goTo(line));
        // A file the user just made opens with the cursor in the editor (files flow 8.10).
        const justMade = takeFocusOnOpen(path);
        const lost = document.activeElement === null || document.activeElement === document.body;
        const back = refocusIfLost.current && lost;
        refocusIfLost.current = false;
        if (refocus.current || justMade || back) {
          refocus.current = false;
          made.focus();
        }
      }
    });
    return () => {
      stopped = true;
      unsubscribe();
      stopLines();
      editorRef.current = undefined;
      editor?.destroy();
    };
  }, [editing, trashedHere, host, path, inPane]);

  /** Reads the text again, and shows no editor until it has: the old text would be stale. */
  function reload(): void {
    setLoaded({ kind: "loading" });
    setRound((n) => n + 1);
  }

  /** Shows and announces the line for a choice that was made. */
  function said(choice: CompareChoice): void {
    setSettled(choice);
    context.announcer.announce(`${filesWords.settled[choice]}.`);
  }

  /** The strip's own choices; a failed one leaves the strip as it was, and Compare shows the reason. */
  async function settleWith(choice: "keep-mine" | "use-other"): Promise<void> {
    try {
      await host.settle(path, choice);
      said(choice);
      refocus.current = true;
      setOutside(host.outside().get(path));
      reload();
    } catch (error) {
      setFailure(errorReasonFor(error));
      setComparing(true);
    }
  }

  /** Asks Code's tree to edit the file's name in its row, and shows the tree so the user sees it. */
  const ways = treeWays(path, context, list);
  const renameInTree = ways.rename;

  /** Open as *kind*, for a file that defines an agent, a workflow or a routine the window can open. */
  function openAsItem(): FileMenuActions["openAsItem"] {
    const asItem = fileAsItem(path);
    const openItem = context.openItem;
    if (asItem === undefined || openItem === undefined) return undefined;
    return { kind: asItem.kind, open: () => openItem(asItem.item) };
  }

  return (
    <section
      className="flex h-full min-h-0 flex-col"
      aria-label={fileName(path)}
      onKeyDown={(event) => {
        // F2 renames from anywhere in the tab, the editor included, as it does on a tree row.
        if (event.key !== "F2" || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        renameInTree();
      }}
    >
      <FileHeader
        path={path}
        titleRef={title}
        inPane={inPane}
        actions={{
          openAsItem: openAsItem(),
          rename: renameInTree,
          remove: () => void removeFile(host, toasts, path),
          copyPath: () => void copyPath(writeClipboard, toasts, path),
        }}
      />
      <LoadNotice loaded={loaded} missing={missing} onRetry={reload} onGoToFiles={ways.goToFiles} />
      {strip === "trash" && trash !== undefined && (
        <TrashedStrip
          announce={(text) => announcer.current.announce(text)}
          onUndo={async () => {
            await trash.undo();
          }}
        />
      )}
      {settled !== undefined && outside === undefined && !comparing && !trashedHere && (
        <p className="px-4 pb-1 text-small text-fg-muted">{filesWords.settled[settled]}</p>
      )}
      {strip === "unreadable" && syntaxLine !== null && (
        <div className="px-4 pb-2">
          <Callout tone="warning">{filesWords.cantBeRead(fileName(path), syntaxLine)}</Callout>
        </div>
      )}
      {strip === "outside" && outside !== undefined && (
        <OutsideStrip
          path={path}
          change={outside}
          onCompare={() => setComparing(true)}
          onKeepMine={() => settleWith("keep-mine")}
          onClose={() => settleWith("use-other")}
        />
      )}
      {comparing && (
        <CompareView
          path={path}
          context={context}
          initialFailure={failure}
          // The editor was closed while comparing, so it reopens from what the files hold now,
          // which includes what was typed before Compare.
          onCancel={() => {
            refocus.current = true;
            setComparing(false);
            setFailure(undefined);
            reload();
          }}
          onDone={(choice) => {
            said(choice);
            refocus.current = true;
            setComparing(false);
            setFailure(undefined);
            setOutside(host.outside().get(path));
            reload();
          }}
        />
      )}
      {editing && (
        <>
          {review.bar}
          <div
            ref={parent}
            className={`min-h-0 flex-1 overflow-hidden ${trashedHere ? "opacity-60" : ""}`}
          />
        </>
      )}
      {editing && !trashedHere && (
        <ProblemsPanel
          problems={problems}
          tooLong={loaded.kind === "ready" && loaded.readOnly}
          elsewhere={elsewhere}
          reveal={reveal}
          onGo={(issue) => editorRef.current?.goTo(issue.line, issue.col)}
          onOpenFile={(other) => context.openItem?.(fileItem(other))}
        />
      )}
    </section>
  );
}
