/** A text a step reads on screen, and the file that holds it, which `steps/places-open.test.ts` checks. */
export interface TextInFile {
  readonly text: string;
  readonly file: string;
}

/** One sidebar place the places step opens: its name, the text its page shows, and its load failure. */
export interface PlacePage {
  /** The place's name in the Places list. */
  readonly place: TextInFile;
  /** The page shows one of these once it has loaded. */
  readonly shows: readonly TextInFile[];
  /** The line the page shows when its first load fails, and the code the results table gives it. */
  readonly failed?: TextInFile & { readonly code: string };
  /**
   * A text the page must also show in a wide window, where it has room for a second pane; the
   * installed app's 800 × 600 window shows one pane, so the step widens it to look.
   */
  readonly wide?: TextInFile;
  /**
   * The `h2` the page's content pane shows with nothing open, which a wide window must show too,
   * unless the page shows one of its `onePage` states. Under 900px, where step `places-open` reads
   * them, those states fill the page with no content pane.
   */
  readonly paneHeading?: TextInFile;
  /**
   * The states the page shows over its whole width under 900px, where step `places-open` reads
   * them, with no content pane to look for. From 900px they sit in the window's list column.
   */
  readonly onePage?: readonly TextInFile[];
}

const placeNames = "packages/studio/shell/src/points/frame.ts";
const changesWords = "packages/studio/features/source-control/src/changes-words.ts";

/**
 * The Changes states shown over the page's whole width under 900px, where step `places-open` reads
 * them, with no content pane; from 900px they sit in the window's list column.
 */
const changesOnePage: readonly TextInFile[] = [
  { text: "Keep a history of your work", file: changesWords },
  { text: "Halonic needs git to keep versions.", file: changesWords },
];

/** The Inbox's New request, which opens its request form; the wait card step clicks it too. */
export const newRequestText: TextInFile = {
  text: "New request",
  file: "packages/studio/features/inbox/src/ui/use-request-pane.tsx",
};

/** The desktop Runs place's name in the Places list; the focus ring step opens it with the keyboard. */
export const runsPlaceText: TextInFile = { text: "Runs", file: placeNames };

/**
 * The places the places step opens, in its order, with the text that tells their pages apart. No words
 * entry point exports these, so `places-open.test.ts` checks each is still in its file.
 */
export const placePages: readonly PlacePage[] = [
  {
    // The demo has a workflow with a `start:` block, so the Inbox offers its request form.
    place: { text: "Inbox", file: placeNames },
    shows: [newRequestText],
    failed: {
      code: "INBOX_LOAD_FAILED",
      text: "Couldn't load the Inbox",
      file: "packages/studio/features/inbox/src/ui/load-lines.tsx",
    },
  },
  {
    // The desktop Runs place is the Runs app (HAL-18725). A fresh install's demo has no run yet,
    // so its summary line says so (run 45705698354). A Paperclip account still connected from an
    // earlier step lists its runs, so the line counts them instead (HAL-20945); `summaryWords`
    // builds that line from pieces, so its test holds the prefix whole. In a wide window, its
    // content pane shows the runs table beside the list (`runs.runs-table`).
    place: runsPlaceText,
    shows: [
      { text: "No runs yet today.", file: "packages/studio/features/runs/src/app/app-run.ts" },
      { text: "Today: ", file: "packages/studio/features/runs/src/app/app-run.test.ts" },
    ],
    wide: { text: "All runs", file: "packages/studio/features/runs/src/ui/runs-table.tsx" },
  },
  {
    // The Library opens on Skills the first time. Its load failure is built from the tab's name,
    // so no file holds the whole line; a failure shows as the sentence missing.
    place: { text: "Library", file: placeNames },
    shows: [
      {
        text: "Instructions your agents can pick up when a task calls for them.",
        file: "packages/studio/features/library/src/library-words.ts",
      },
    ],
  },
  {
    // Whether the demo's folder keeps a history depends on the install, so each state passes. In
    // a wide window, a folder with history shows the content pane's "Changes" beside the list
    // (`source-control.list-column`). Under 900px, where step `places-open` reads them, the
    // states without history or git fill the page with no content pane; from 900px they sit in
    // the window's list column, and the content pane shows "Changes" alone.
    place: { text: "Changes", file: placeNames },
    shows: [
      { text: "Since your last version", file: changesWords },
      { text: "Nothing has changed since your last version.", file: changesWords },
      ...changesOnePage,
    ],
    failed: { code: "CHANGES_LOAD_FAILED", text: "Couldn't load changes", file: changesWords },
    paneHeading: { text: "Changes", file: changesWords },
    onePage: changesOnePage,
  },
];
