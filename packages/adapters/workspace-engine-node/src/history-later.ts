// A watch opened without history keeps looking for it: Turn on history in a
// running app adds `.git` after the engine opened, and nothing reopens the
// engine then (HAL-22248). Until history is found, every read looks again;
// once found, it is kept until the watch closes.

import { LiveRoutines, type LiveRoutinesOptions } from "@halonicjs/app";
import type { DefinitionStore } from "@halonicjs/ports";
import { VersionRefusedError } from "./version-refused.ts";
import type { OpenedHistory, OpenWorkspaceHistory } from "./watched-versions.ts";

type Placed = Awaited<ReturnType<LiveRoutines["list"]>>;
type DueRun = Parameters<LiveRoutines["targetUnavailable"]>[0];
type Unavailable = Awaited<ReturnType<LiveRoutines["targetUnavailable"]>>;
type Version = Awaited<ReturnType<LiveRoutines["runVersion"]>>;

/** The history of a watch, opened when it opens or on the first read that finds it. */
export class HistoryLater {
  readonly #root: string;
  readonly #openHistory: OpenWorkspaceHistory;
  #history: OpenedHistory | null;
  /** The open in progress, so reads at the same time open the history once. */
  #opening: Promise<OpenedHistory | null> | undefined;
  #closed = false;

  constructor(root: string, openHistory: OpenWorkspaceHistory, history: OpenedHistory | null) {
    this.#root = root;
    this.#openHistory = openHistory;
    this.#history = history;
  }

  /**
   * The history as it is now: the one opened before, else opened now if the
   * workspace has it.
   *
   * @throws VersionRefusedError `history-unavailable` when the workspace has history but it can't be opened
   */
  async now(): Promise<OpenedHistory | null> {
    if (this.#history !== null || this.#closed) return this.#history;
    this.#opening ??= this.#open().finally(() => {
      this.#opening = undefined;
    });
    return await this.#opening;
  }

  async #open(): Promise<OpenedHistory | null> {
    let opened: OpenedHistory | null;
    try {
      opened = await this.#openHistory(this.#root);
    } catch (error) {
      throw new VersionRefusedError({ reason: "history-unavailable" }, error);
    }
    if (opened !== null && this.#closed) {
      // The watch closed while it opened: nobody would close it later.
      await opened.close();
      return null;
    }
    this.#history = opened;
    return opened;
  }

  /** Closes the history, if one was opened; none is opened after. */
  async close(): Promise<void> {
    this.#closed = true;
    await this.#opening?.catch(() => {
      // The read that started it got its error; closing only waits for it.
    });
    await this.#history?.close();
  }
}

/**
 * The routines of a watch opened without history: read from the saved files
 * until {@link HistoryLater} finds history, then from it, as a watch opened
 * with history reads them. Each public method of {@link LiveRoutines} needs an
 * override here, or it would read the routines of the saved files forever.
 */
export class RoutinesHistoryLater extends LiveRoutines {
  readonly #history: HistoryLater;
  readonly #saved: DefinitionStore;
  #current: LiveRoutines;
  #withHistory = false;

  constructor(
    options: LiveRoutinesOptions & { readonly saved: DefinitionStore },
    history: HistoryLater,
  ) {
    super(options);
    this.#history = history;
    this.#saved = options.saved;
    this.#current = new LiveRoutines(options);
  }

  /** The routines as the history now has them; see {@link LiveRoutines.list}. */
  override async list(): Promise<Placed> {
    return await (await this.#routinesNow()).list();
  }

  /** See {@link LiveRoutines.listLoaded}. */
  override async listLoaded(): Promise<Placed> {
    return await (await this.#routinesNow()).listLoaded();
  }

  /** See {@link LiveRoutines.targetUnavailable}. */
  override async targetUnavailable(run: DueRun): Promise<Unavailable> {
    return await (await this.#routinesNow()).targetUnavailable(run);
  }

  /** See {@link LiveRoutines.runVersion}: a git version once history is found. */
  override async runVersion(): Promise<Version> {
    return await (await this.#routinesNow()).runVersion();
  }

  async #routinesNow(): Promise<LiveRoutines> {
    if (this.#withHistory) return this.#current;
    const history = await this.#history.now();
    if (history !== null) {
      this.#current = new LiveRoutines({ vcs: history.vcs, saved: this.#saved });
      this.#withHistory = true;
    }
    return this.#current;
  }
}
