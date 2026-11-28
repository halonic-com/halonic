import { foldName, PROTECTED_TOP_NAMES } from "@halonicjs/format";
import { FilesHostService } from "@halonicjs/studio-feature-files/api";
import { InboxService, waitingCount } from "@halonicjs/studio-feature-inbox/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import { ChangesListService, type ChangesRead } from "@halonicjs/studio-feature-source-control/api";
import type {
  FolderFacts,
  FolderFactsSource,
  FolderGitState,
  ServiceKey,
  ServiceTarget,
} from "@halonicjs/studio-shell";

/** How the rail names each answer the open folder's history gives. */
const gitStates: Readonly<Record<ChangesRead["kind"], FolderGitState>> = {
  ready: "repository",
  "not-a-repository": "not-a-repository",
  "no-git": "no-git-program",
  "nested-repository": "inside-a-larger-repository",
};

/** A service whose state the facts read, and that says when it may have changed. */
interface Watched<State> {
  readonly state: State;
  subscribe(listener: () => void): () => void;
}

/** The services a folder's facts come from; each may be missing, as the Inbox in a browser. */
interface FactServices {
  /** The Changes list, which reads the folder's history for the Changes page too. */
  readonly changes: Watched<{ readonly read: ChangesRead | undefined }> | undefined;
  readonly runs: Watched<{ readonly runs: readonly unknown[] }> | undefined;
  readonly inbox: Watched<{ readonly items: Parameters<typeof waitingCount>[0] }> | undefined;
  /** The folder's files, which say whether a code folder is inside. */
  readonly files: ListedFiles | undefined;
}

/** The folder's files: listed on demand, and saying when they may have changed. */
interface ListedFiles {
  list(): Promise<{ readonly paths: readonly string[] }>;
  subscribe(listener: () => void): () => void;
}

/**
 * Top-level folders that hold the workspace's own data, not code, though no kind places a file
 * there: the inputs a workflow's examples name, and the agents' working folders.
 */
const dataFolders: ReadonlySet<string> = new Set(["examples", "files"]);
const formatNames: ReadonlySet<string> = new Set(PROTECTED_TOP_NAMES.map(foldName));

/**
 * Whether a file's path from the folder lies in a code folder: a top-level folder, such as
 * `src/`, that the workspace format doesn't use and that isn't hidden.
 */
function inCodeFolder(path: string): boolean {
  const slash = path.indexOf("/");
  if (slash <= 0) return false;
  const top = path.slice(0, slash);
  if (top.startsWith(".")) return false;
  const folded = foldName(top);
  return !formatNames.has(folded) && !dataFolders.has(folded);
}

/**
 * The open folder's facts for the icon rail (`studio.folder-facts`), read from the folder's own
 * services: the Changes list for the git state, the Runs list for recorded runs, the Inbox for
 * what waits, the Files host for a code folder inside. They read git, runs and files themselves,
 * so the facts add only a listing of the files while the rail listens. Studio opens workspace
 * projects only for now, so the kind is a workspace project with items.
 */
export class FolderFactsFromServices implements FolderFactsSource {
  readonly #services: FactServices;
  readonly #listeners = new Set<() => void>();
  #git: FolderGitState = "repository";
  #codeFolderInside = false;
  /** Counts the listings asked for, so only the newest one's answer counts. */
  #listing = 0;
  #facts: FolderFacts;
  #stop: (() => void) | undefined;

  constructor(services: FactServices) {
    this.#services = services;
    this.#facts = this.#read();
  }

  /** The facts now: the same object until one of them changes. */
  get facts(): FolderFacts {
    return this.#facts;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    if (this.#stop === undefined) this.#start();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) {
        this.#stop?.();
        this.#stop = undefined;
      }
    };
  }

  #start(): void {
    const { changes, runs, inbox, files } = this.#services;
    const changed = () => this.#changed();
    const listFiles = () => this.#listFiles();
    const stops = [
      changes?.subscribe(changed),
      runs?.subscribe(changed),
      inbox?.subscribe(changed),
      files?.subscribe(listFiles),
    ];
    this.#stop = () => {
      // An answer that comes after the rail stopped listening is dropped.
      this.#listing += 1;
      for (const stop of stops) stop?.();
    };
    // What changed before the first listener came, such as a run starting, shows at once.
    this.#changed();
    listFiles();
  }

  /** Lists the files again; until the answer comes, and when the listing fails, the last answer stays. */
  #listFiles(): void {
    const files = this.#services.files;
    if (files === undefined) return;
    this.#listing += 1;
    const listing = this.#listing;
    files.list().then(
      ({ paths }) => {
        if (listing !== this.#listing) return;
        this.#codeFolderInside = paths.some(inCodeFolder);
        this.#changed();
      },
      (error: unknown) => {
        if (listing !== this.#listing) return;
        console.error("The folder's files could not be listed for the icon rail.", error);
      },
    );
  }

  #changed(): void {
    const next = this.#read();
    if (sameFacts(next, this.#facts)) return;
    this.#facts = next;
    for (const listener of [...this.#listeners]) listener();
  }

  #read(): FolderFacts {
    const { changes, runs, inbox } = this.#services;
    // Until the history's first answer, and while it can't be read, the last state stays.
    const read = changes?.state.read;
    if (read !== undefined) this.#git = gitStates[read.kind];
    return {
      kind: "workspace-project",
      hasItems: true,
      hasCodeFolderInside: this.#codeFolderInside,
      git: this.#git,
      runsRecorded: (runs?.state.runs.length ?? 0) > 0,
      waitingCount: inbox === undefined ? 0 : waitingCount(inbox.state.items),
    };
  }
}

/** The facts of a folder whose services are built: `shell.services.instantiate(services)` ran. */
export function folderFactsOf(services: ServiceTarget): FolderFactsSource {
  return new FolderFactsFromServices({
    changes: find(services, ChangesListService),
    runs: find(services, RunsListService),
    inbox: find(services, InboxService),
    files: find(services, FilesHostService),
  });
}

/** A service the folder may not have, as the Inbox in a browser without one. */
function find<Service>(services: ServiceTarget, key: ServiceKey<Service>): Service | undefined {
  return services.has(key) ? services.get(key) : undefined;
}

function sameFacts(left: FolderFacts, right: FolderFacts): boolean {
  return (Object.keys(left) as (keyof FolderFacts)[]).every((key) => left[key] === right[key]);
}
