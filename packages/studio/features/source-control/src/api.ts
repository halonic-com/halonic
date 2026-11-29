/**
 * The services and types other features may use. Features import each
 * other only through this file. The app provides `ChangesSourceService` for
 * each open workspace; the Changes page and the sidebar's count read it.
 */
import type { VcsChange } from "@halonicjs/ports";
import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";

/** What the workspace folder's history holds right now. */
export type ChangesRead =
  /** The folder is a git repository; `changes` is every changed file since the last version. */
  | { readonly kind: "ready"; readonly changes: readonly VcsChange[] }
  /** The folder isn't a git repository yet. */
  | { readonly kind: "not-a-repository" }
  /** The git program isn't on this computer. */
  | { readonly kind: "no-git" }
  /**
   * The folder sits inside a larger git repository whose top is outside the opened folder, so the
   * shell won't run git on it. The page only says so (HAL-9756).
   */
  | { readonly kind: "nested-repository" };

/** One changed file's text in the last version and now. `null` is a file that isn't there. */
export interface FileTexts {
  readonly before: string | null;
  readonly after: string | null;
}

/** What {@link ChangesSource.replaceFile} did. */
export type ReplaceResult = "replaced" | "changed-on-disk";

/** One file's text as a discard found it, for {@link ChangesSource.keepCopy}. */
export interface KeptFile {
  readonly path: string;
  readonly text: string;
}

/** What {@link ChangesSource.createVersion} records. */
export interface VersionInput {
  /** The message of the version: its name, then its notes. */
  readonly message: string;
  /** The files that go into it, from the workspace folder; a renamed file lists both its paths. */
  readonly paths: readonly string[];
}

/** Who versions are from: the name and email git writes on each one. An empty text is not set. */
export interface Identity {
  readonly name: string;
  readonly email: string;
}

/** One version in the history: a recorded set of changes. */
export interface Version {
  /** The version's full id. */
  readonly id: string;
  /** Its name: the first line of its message. */
  readonly name: string;
  /** The rest of its message; empty when it has none. */
  readonly notes: string;
  /** Who recorded it. */
  readonly author: string;
  /** When it was recorded, in milliseconds since 1970. */
  readonly at: number;
  /** The files it changed, from the workspace folder; none for a version that changed nothing. */
  readonly files: readonly string[];
}

/** What {@link ChangesSource.getUpdates} found. */
export type UpdatesResult =
  /**
   * The shared copy had `count` newer versions; they are in the workspace now. `people` recorded
   * them, each name once, in the order they first appear.
   */
  | { readonly kind: "got"; readonly count: number; readonly people: readonly string[] }
  /** The shared copy has nothing newer. */
  | { readonly kind: "up-to-date" }
  /** The shared copy and this workspace both have versions the other lacks; nothing was changed. */
  | { readonly kind: "both-moved" };

/** How one item both sides changed is settled: this side's, the shared copy's, or both. */
export type UpdateChoice = "mine" | "theirs" | "both";

/** One item that both this workspace and the shared copy changed, and the person must choose for. */
export interface UpdateItem {
  readonly path: string;
  /** The item's text in this workspace's last version; `null` where this side deleted it. */
  readonly mine: string | null;
  /** The item's text in the shared copy; `null` where the shared copy deleted it. */
  readonly theirs: string | null;
  /** What the person chose, `undefined` while they haven't. */
  readonly choice: UpdateChoice | undefined;
  /** Where the shared copy's text was saved by `both`; `undefined` for every other choice. */
  readonly copy: string | undefined;
}

/** A merge of the shared copy's versions into this workspace that is started and not finished. */
export interface UpdateMerge {
  /** The items to choose for, sorted by path. */
  readonly items: readonly UpdateItem[];
  /** How many versions the shared copy has that this workspace lacked. */
  readonly versions: number;
  /** Who recorded those versions, each name once, in the order they first appear. */
  readonly people: readonly string[];
}

/** What {@link ChangesSource.startMerge} found. */
export type MergeStart =
  /** Both sides have new versions; the merge is started and nothing is chosen yet. */
  | { readonly kind: "started"; readonly merge: UpdateMerge }
  /** One side is ahead of the other, so no choosing is needed: Get updates does it. */
  | { readonly kind: "not-needed" };

/** The history of one open workspace, as the app provides it. */
export interface ChangesSource {
  /** Reads what changed since the last version. Throws when git answers with an error. */
  readonly read: () => Promise<ChangesRead>;
  /** Reads one changed file's text in the last version and now. Throws when it can't be read as text. */
  readonly readTexts: (change: VcsChange) => Promise<FileTexts>;
  /**
   * Replaces a file's text, only while it still holds `expected` (`null` for a file that isn't
   * there); otherwise nothing is written and the answer is `"changed-on-disk"`.
   */
  readonly replaceFile: (
    path: string,
    text: string,
    expected: string | null,
  ) => Promise<ReplaceResult>;
  /**
   * Deletes a file, only while it still holds `expected`; otherwise nothing is removed and the
   * answer is `"changed-on-disk"`.
   */
  readonly removeFile: (path: string, expected: string) => Promise<ReplaceResult>;
  /**
   * Keeps a copy of what a discard is about to throw away, where Halonic's own data lives
   * (`.studio/`), so it stays out of the history. Throws when the copy can't be kept.
   */
  readonly keepCopy: (files: readonly KeptFile[]) => Promise<void>;
  /**
   * Reads the newest `limit` versions that touch the workspace folder, newest first. A folder
   * without history or without a version gives none. Throws when git answers with an error.
   */
  readonly readHistory: (limit: number) => Promise<readonly Version[]>;
  /** A file of the workspace folder as it is now; `null` where there is none. */
  readonly readFile: (path: string) => Promise<string | null>;
  /**
   * A file as the version `versionId` (a full id from {@link readHistory}) has it; `null` where
   * that version has no such file. Throws when the version can't be read.
   */
  readonly readAtVersion: (versionId: string, path: string) => Promise<string | null>;
  /**
   * The files of the workspace folder that differ between the version `versionId` and how they
   * are now, a renamed file with both its paths; files not in any version yet are left out.
   * Throws when the version can't be read.
   */
  readonly listChangedSince: (versionId: string) => Promise<readonly string[]>;
  /** Records a version of exactly `paths`; other files stay as changes. Throws when git refuses. */
  readonly createVersion: (input: VersionInput) => Promise<void>;
  /**
   * Who versions of this workspace are from, as git would write it (this workspace's own setting,
   * else the person's own on this computer). A part that isn't set is an empty text.
   */
  readonly readIdentity: () => Promise<Identity>;
  /**
   * Sets who versions of this workspace are from, in this workspace's own history settings.
   * Throws, with a reason a person can read, when git refuses.
   */
  readonly setIdentity: (identity: Identity) => Promise<void>;
  /**
   * Turns the folder into a repository and keeps `.studio/` out of it (`.gitignore`),
   * so Halonic can save versions of it.
   */
  readonly turnOnHistory: () => Promise<void>;
  /** Whether the folder has a place to share to and get updates from. `false` for a folder with no history. */
  readonly hasRemote: () => Promise<boolean>;
  /**
   * Makes `address` (a git address that passed `isShareAddress`) the place to share to and get
   * updates from. Throws, with a reason a person can read, when git refuses it.
   */
  readonly addRemote: (address: string) => Promise<void>;
  /**
   * How many versions this workspace has that the shared copy lacks, by what git last knew of the
   * shared copy (nothing is fetched; {@link checkUpdates} does that). Before the first share it is
   * every version the shared copy doesn't have, counted at most a thousand. Throws when git
   * answers with an error.
   */
  readonly countUnshared: () => Promise<number>;
  /**
   * The ids of the versions in History (those that touch the workspace folder) that the shared
   * copy lacks, newest first, by what git last knew of the shared copy (nothing is fetched). Before
   * the first share it is every version in History, at most a thousand. Throws when git answers
   * with an error.
   */
  readonly listUnshared: () => Promise<readonly string[]>;
  /**
   * Asks the shared copy what it has now and gives how many versions it holds that this
   * workspace lacks (a bigger count than a thousand reads as a thousand). Throws, with a reason a
   * person can read, when the shared copy can't be reached or doesn't accept the sign-in.
   */
  readonly checkUpdates: () => Promise<number>;
  /**
   * Sends this workspace's versions to the shared copy. Throws, with a reason a person can read,
   * when the shared copy can't be reached, doesn't accept the sign-in, or has versions this
   * workspace lacks; nothing is forced then.
   */
  readonly share: () => Promise<void>;
  /**
   * Brings in the shared copy's newer versions, only when this workspace has none the shared copy
   * lacks (a fast-forward). Changes nothing otherwise. Throws, with a reason a person can read,
   * when the shared copy can't be reached or git refuses.
   */
  readonly getUpdates: () => Promise<UpdatesResult>;
  /**
   * Starts combining the shared copy's versions with this workspace's, for when both have new
   * ones. Everything the shared copy changed and this workspace didn't comes in at once; the
   * items both changed wait for {@link chooseUpdate}. No file ever holds conflict markers.
   * Throws, with a reason a person can read, when the shared copy can't be reached, git refuses,
   * or a file the shared copy changed also has changes not in a version here; nothing changes then.
   */
  readonly startMerge: () => Promise<MergeStart>;
  /** The merge that is started and not finished, as the person left it; `null` when none is. */
  readonly readMerge: () => Promise<UpdateMerge | null>;
  /**
   * Settles one item of the started merge. `both` keeps this side's text where it is and saves
   * the shared copy's next to it as `name (label).ext`; it needs the item to exist on both
   * sides. Throws when the item is not one of the merge's, is already chosen, or its file
   * changed since the merge read it.
   */
  readonly chooseUpdate: (path: string, choice: UpdateChoice, label: string) => Promise<void>;
  /** Takes a choice back, leaving the item as it was before the person chose. */
  readonly undoUpdateChoice: (path: string) => Promise<void>;
  /**
   * Completes the started merge as one version with `message`, once every item is chosen.
   * Throws when one isn't, or git refuses.
   */
  readonly finishMerge: (message: string) => Promise<void>;
  /** Drops the started merge and puts every file back as it was before it; changes not in a version stay. */
  readonly cancelMerge: () => Promise<void>;
  /** Calls `listener` when the window comes to the front or a save may have changed a file; returns a function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** The open workspace's history. The app provides it for each open workspace. */
export const ChangesSourceService: ServiceKey<ChangesSource> =
  serviceKey<ChangesSource>("source-control.source");

/** How a Create version opened through {@link VersionDialog.open} ended. */
export type VersionDialogOutcome =
  /** The version was made: the items are live now. */
  | "made"
  /** The person closed the dialog, or "Who should versions be from?" before it, without a version. */
  | "cancelled";

/** What another feature tells Create version besides its items; see {@link VersionDialog.open}. */
export interface VersionDialogOptions {
  /**
   * The name of the routine or agent the version makes live, as "Review and make live" opens it.
   * Create version then says so under its title, and its success toast says "<name> is live.".
   */
  readonly makesLive?: string | undefined;
}

/**
 * Create version, for other features: the agent page's "Review and make live" and a run dialog's
 * "Make live first" open it with only their own items in it (requirement
 * `source-control.create-version-elsewhere`).
 */
export interface VersionDialog {
  /**
   * Opens Create version with only `paths` in it, over whatever page is open; when the workspace
   * has no name or email for versions yet, "Who should versions be from?" comes first. The answer
   * comes once a version is made or the dialog is closed. It is `"cancelled"` at once when the
   * folder has no history, and when another Create version replaces this one.
   */
  readonly open: (
    paths: readonly string[],
    options?: VersionDialogOptions,
  ) => Promise<VersionDialogOutcome>;
}

/** Create version for other features. The source control feature provides it for each open workspace. */
export const VersionDialogService: ServiceKey<VersionDialog> = serviceKey<VersionDialog>(
  "source-control.version-dialog",
);

/**
 * Whether the developer view is on (Settings → Developer → Show files and branches). The
 * Changes page shows per-file Discard and "Discard this part" only while it is. Where no one
 * provides it, the view is off.
 */
export interface DeveloperView {
  /** Whether the developer view is on now. */
  readonly enabled: () => boolean;
  /** Calls `listener` when it is turned on or off; returns a function that stops the calls. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** The window's developer view, when the app provides one. */
export const DeveloperViewService: ServiceKey<DeveloperView> = serviceKey<DeveloperView>(
  "source-control.developer-view",
);

/**
 * Whether Create version also shares the version, as the person last chose it in this workspace
 * (checklist part 2, 2.6). It starts off, since a shared version can't be taken back.
 */
export interface ShareChoice {
  /** Whether "Share with your team right away" is ticked now. */
  readonly read: () => boolean;
  /** Remembers the person's choice for the next Create version. */
  readonly write: (shareRightAway: boolean) => void;
}

/** The workspace's remembered choice, when the app provides it; without it the box starts off. */
export const ShareChoiceService: ServiceKey<ShareChoice> = serviceKey<ShareChoice>(
  "source-control.share-choice",
);

/** How many of a version's tests passed the last time they ran. */
export interface TestTally {
  readonly passed: number;
  readonly total: number;
}

/**
 * The tests of the workflows in a version, for Create version's tests line (checklist part 2,
 * 2.6, CHECK Tests). Where no one provides it, the dialog shows no tests line.
 */
export interface VersionTests {
  /**
   * The last known result of the tests of the workflows among `paths`, a workflow's file or its
   * test file; `undefined` when none of them has a known result. It never starts tests.
   */
  readonly lastResult: (paths: readonly string[]) => Promise<TestTally | undefined>;
  /** Runs those tests again and answers their new result. Absent while the app can't run them. */
  readonly runAgain?: ((paths: readonly string[]) => Promise<TestTally | undefined>) | undefined;
}

/** The workspace's workflow tests, when the app provides them. */
export const VersionTestsService: ServiceKey<VersionTests> = serviceKey<VersionTests>(
  "source-control.version-tests",
);

export { ChangesList, ChangesListService } from "./changes-list.ts";
export type { ChangesListState } from "./changes-list-state.ts";
