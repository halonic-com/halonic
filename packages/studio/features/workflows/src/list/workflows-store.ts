import {
  changesBetween,
  type ListChange,
  type ListPage,
  type ListRange,
  pageOf,
  type ServiceKey,
  serviceKey,
} from "@halonicjs/app";
import type { WorkflowListing, WorkflowRef, WorkflowsHost, WorkflowView } from "../api.ts";
import { type Load, LoadStore, type ReasonOf } from "../page/load-store.ts";

/** One workflow in the list, as plain data. Its `id` is `<hub>/<workflow>`, unique across hubs. */
export interface WorkflowItem {
  readonly id: string;
  readonly ref: WorkflowRef;
  readonly name: string;
  readonly description?: string;
  readonly problems: WorkflowListing["problems"];
  readonly runs: WorkflowListing["runs"];
}

/** The name the list's change events carry (`ListChange.list`). */
export const workflowsList = "workflows";

/** The list's item for one listing; leaves out what the listing doesn't have. */
export function workflowItemOf(listing: WorkflowListing): WorkflowItem {
  const { hubId, id, name, description, problems, runs } = listing;
  return {
    id: `${hubId}/${id}`,
    ref: { hubId, id },
    name,
    ...(description === undefined ? {} : { description }),
    problems: { errors: problems.errors, warnings: problems.warnings },
    runs: { waiting: runs.waiting, running: runs.running },
  };
}

/**
 * The Workflows feature without screens: reads the list by range or cursor, says how it changed
 * by id rather than sending it again, opens a workflow and starts its run. Plain data only, so a
 * headless app or a second renderer drives it as the Studio does.
 */
export class WorkflowsStore {
  private readonly host: WorkflowsHost;
  private readonly reasonOf: ReasonOf;
  private shown: readonly WorkflowItem[] = [];

  /** `reasonOf` words a failed read, such as the Studio's `failureReason`. */
  constructor(host: WorkflowsHost, reasonOf: ReasonOf) {
    this.host = host;
    this.reasonOf = reasonOf;
  }

  /**
   * One range of the list, in the host's order, such as "items 200–260" or "the 20 older than X".
   *
   * @throws ListCursorError (as a rejection) when the cursor is a workflow no longer listed
   */
  async page(range: ListRange): Promise<ListPage<WorkflowItem>> {
    const items = await this.read();
    return pageOf(items, range);
  }

  /**
   * Calls `onChange` with the ids and items that changed each time the host's list does; a read
   * that changes nothing says nothing. A read that fails keeps the list as it was and calls
   * `onFailed` with the reason; the next change reads it again. Returns the way to stop.
   */
  watch(
    onChange: (change: ListChange<WorkflowItem>) => void,
    onFailed: (reason: string) => void,
  ): () => void {
    return this.host.subscribe(() => {
      const before = this.shown;
      this.read().then(
        (after) => {
          const change = changesBetween(workflowsList, before, after);
          const changed = change.added.length + change.updated.length + change.removed.length;
          if (changed > 0) onChange(change);
        },
        (error: unknown) => onFailed(this.reasonOf(error)),
      );
    });
  }

  /** Reads one workflow; the store's `snapshot` is its load. Call `stop` when done with it. */
  open(ref: WorkflowRef): LoadStore<WorkflowView> {
    const store = new LoadStore(
      {
        fetch: () => this.host.read(ref),
        subscribe: (onChange) => this.host.subscribe(onChange),
      },
      this.reasonOf,
    );
    store.start();
    return store;
  }

  /**
   * Starts a run of the workflow with `input` and returns its id.
   *
   * @throws Error (as a rejection) where the app has no engine to start runs
   */
  async startRun(ref: WorkflowRef, input: Record<string, unknown>): Promise<string> {
    if (this.host.startRun === undefined) {
      throw new Error("This app can't start runs: it has no engine.");
    }
    const { runId } = await this.host.startRun(ref, input);
    return runId;
  }

  private async read(): Promise<readonly WorkflowItem[]> {
    const listings = await this.host.list();
    this.shown = listings.map(workflowItemOf);
    return this.shown;
  }
}

/** A workflow's load once it is no longer loading; what the `workflows.open` command answers. */
export type OpenedWorkflow = Exclude<Load<WorkflowView>, { readonly kind: "loading" }>;

/** The {@link WorkflowsStore} on the open workspace's host (`workflows.store`). */
export const WorkflowsStoreService: ServiceKey<WorkflowsStore> =
  serviceKey<WorkflowsStore>("workflows.store");
