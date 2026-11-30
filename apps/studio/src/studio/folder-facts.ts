import {
  agentCardsOf,
  InboxService,
  waitingAgentCards,
  waitingCount,
} from "@halonicjs/studio-feature-inbox/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import { ChangesListService, type ChangesRead } from "@halonicjs/studio-feature-source-control/api";
import { AgentMessagingService } from "@halonicjs/studio-services";
import type {
  FolderFacts,
  FolderFactsSource,
  FolderGitState,
  ServiceKey,
  ServiceTarget,
} from "@halonicjs/studio-shell";
import { filesChangedGapMs, spaced } from "../changes/changes-wakes.ts";
import { type FolderPaths, inCodeFolder } from "./code-folder-inside.ts";
import type { FolderItems, FolderItemsAnswer } from "./folder-items.ts";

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
  /** The agents' cards, which wait in the Inbox too (`inbox.one-count`). */
  readonly agentCards:
    | Watched<{ readonly items: Parameters<typeof waitingAgentCards>[0] }>
    | undefined;
  /** The folder's paths, which say whether a code folder is inside. */
  readonly paths: FolderPaths | undefined;
  /** The folder's kind and whether it holds items, read when the paths are listed. */
  readonly items?: FolderItems | undefined;
  /**
   * Calls its listener whenever the window comes to the front, and returns a function that stops
   * it. A folder made outside Studio while the window was behind shows then (rail flows, line 7).
   */
  readonly front?: ((listener: () => void) => () => void) | undefined;
}

/**
 * The open folder's facts for the icon rail (`studio.folder-facts`), read from the folder's own
 * services: the Changes list for the git state, the Runs list for recorded runs, the Inbox for
 * what waits. They read git and runs themselves; the facts list the folder's paths for a code
 * folder inside, and load it for its kind and items, while the rail listens and at most once per
 * {@link filesChangedGapMs}, and again when the window comes to the front.
 */
export class FolderFactsFromServices implements FolderFactsSource {
  readonly #services: FactServices;
  readonly #listeners = new Set<() => void>();
  #git: FolderGitState = "repository";
  #codeFolderInside = false;
  /** Whether the paths were listed once, or can't be: without `paths` there is nothing to list. */
  #settled: boolean;
  /** Until the first load answers, and while loads fail, a workspace project with items. */
  #items: FolderItemsAnswer = { kind: "workspace-project", hasItems: true };
  /** Counts the listings asked for, so only the newest one's answer counts. */
  #listing = 0;
  /** Counts the loads asked for, so only the newest one's answer counts. */
  #itemsReading = 0;
  #facts: FolderFacts;
  #stop: (() => void) | undefined;

  constructor(services: FactServices) {
    this.#services = services;
    this.#settled = services.paths === undefined;
    this.#facts = this.#read();
  }

  /** The facts now: the same object until one of them changes. */
  get facts(): FolderFacts {
    return this.#facts;
  }

  /**
   * False until the first listing of the folder's paths answers or fails, so the rail doesn't
   * name a code folder that was there all along (`shell.rail-entry-announce`).
   */
  get settled(): boolean {
    return this.#settled;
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
    const { changes, runs, inbox, agentCards, paths, front } = this.#services;
    const changed = () => this.#changed();
    // Every keystroke is a change of the files, so a burst of them lists once at its start and
    // once at its end, as the Changes list reads git (HAL-14812).
    const listing = spaced(() => {
      this.#listPaths();
      this.#readItems();
    }, filesChangedGapMs);
    const stops = [
      changes?.subscribe(changed),
      runs?.subscribe(changed),
      inbox?.subscribe(changed),
      agentCards?.subscribe(changed),
      paths?.subscribe(() => listing.ask()),
      // What happened to the folder while the window was behind is read when it comes back.
      front?.(() => {
        this.#changed();
        listing.ask();
      }),
    ];
    this.#stop = () => {
      listing.stop();
      // An answer that comes after the rail stopped listening is dropped.
      this.#listing += 1;
      this.#itemsReading += 1;
      for (const stop of stops) stop?.();
    };
    // What changed before the first listener came, such as a run starting, shows at once.
    this.#changed();
    listing.ask();
  }

  /**
   * Lists the paths again; until the answer comes, and when the listing fails, the last answer
   * stays.
   */
  #listPaths(): void {
    const paths = this.#services.paths;
    if (paths === undefined) return;
    this.#listing += 1;
    const listing = this.#listing;
    paths.list().then(
      (listed) => {
        if (listing !== this.#listing) return;
        this.#codeFolderInside = listed.some(inCodeFolder);
        this.#settle();
      },
      (error: unknown) => {
        if (listing !== this.#listing) return;
        console.error("The folder's files could not be listed for the icon rail.", error);
        this.#settle();
      },
    );
  }

  /** Reads the facts after a listing; the first one also tells the rail they are settled. */
  #settle(): void {
    if (this.#settled) {
      this.#changed();
      return;
    }
    this.#settled = true;
    const next = this.#read();
    if (!sameFacts(next, this.#facts)) this.#facts = next;
    this.#tell();
  }

  /** Loads the folder for its kind and items; the last answer stays as for the paths. */
  #readItems(): void {
    const items = this.#services.items;
    if (items === undefined) return;
    this.#itemsReading += 1;
    const reading = this.#itemsReading;
    items.read().then(
      (answer) => {
        if (reading !== this.#itemsReading) return;
        this.#items = answer;
        this.#changed();
      },
      (error: unknown) => {
        if (reading !== this.#itemsReading) return;
        console.error("The folder's items could not be loaded for the icon rail.", error);
      },
    );
  }

  #changed(): void {
    const next = this.#read();
    if (sameFacts(next, this.#facts)) return;
    this.#facts = next;
    this.#tell();
  }

  #tell(): void {
    for (const listener of [...this.#listeners]) listener();
  }

  #read(): FolderFacts {
    const { changes, runs, inbox, agentCards } = this.#services;
    // Until the history's first answer, and while it can't be read, the last state stays.
    const read = changes?.state.read;
    if (read !== undefined) this.#git = gitStates[read.kind];
    return {
      kind: this.#items.kind,
      hasItems: this.#items.hasItems,
      hasCodeFolderInside: this.#codeFolderInside,
      git: this.#git,
      runsRecorded: (runs?.state.runs.length ?? 0) > 0,
      waitingCount:
        (inbox === undefined ? 0 : waitingCount(inbox.state.items)) +
        (agentCards === undefined ? 0 : waitingAgentCards(agentCards.state.items)),
    };
  }
}

/**
 * The facts of a folder whose services are built: `shell.services.instantiate(services)` ran.
 * Without `paths`, as in a browser, no code folder is inside; without `items`, the folder is a
 * workspace project with items. `front` says when the window comes
 * to the front (`frontOf`), where the facts are read again.
 */
export function folderFactsOf(
  services: ServiceTarget,
  paths?: FolderPaths,
  front?: (listener: () => void) => () => void,
  items?: FolderItems,
): FolderFactsSource {
  return new FolderFactsFromServices({
    changes: find(services, ChangesListService),
    runs: find(services, RunsListService),
    inbox: find(services, InboxService),
    agentCards: agentCardsOfServices(services),
    paths,
    front,
    items,
  });
}

/** A service the folder may not have, as the Inbox in a browser without one. */
function find<Service>(services: ServiceTarget, key: ServiceKey<Service>): Service | undefined {
  return services.has(key) ? services.get(key) : undefined;
}

/** The agents' cards, when the folder has `AgentMessaging`. */
function agentCardsOfServices(services: ServiceTarget): FactServices["agentCards"] {
  const messaging = find(services, AgentMessagingService);
  return messaging === undefined ? undefined : agentCardsOf(messaging);
}

function sameFacts(left: FolderFacts, right: FolderFacts): boolean {
  return (Object.keys(left) as (keyof FolderFacts)[]).every((key) => left[key] === right[key]);
}
