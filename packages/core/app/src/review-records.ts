// Keeps the review records of one workspace in a store of their own, rooted
// at the workspace's review folder in the profile (`reviewFolder()` of
// `workspaceFolders`), never in the workspace (HAL-3417). A record decides
// what Try it leaves out, so it lives where the trust records do: git can't
// bring one in, and no version, snapshot or Share carries one. The store is
// a plain `DefinitionStore`, so this works the same in a folder and in memory.

import type { DefinitionStore, Digest } from "@halonicjs/ports";
import type { FolderLayout } from "@halonicjs/workspace";
import {
  isHalonicData,
  parseReviewRecord,
  type ReviewRecord,
  reviewRecordPath,
  serializeReviewRecord,
} from "./review-record.ts";

/** What {@link ReviewRecords.read} found for one file. */
export type ReviewRecordRead =
  | { readonly status: "none" }
  | { readonly status: "found"; readonly record: ReviewRecord }
  | {
      readonly status: "unreadable";
      /** What is wrong with it, such as "it isn't valid JSON". */
      readonly reason: string;
    };

/** A record removed because it couldn't be read. */
export interface DroppedReviewRecord {
  /** The file it was about, or `null` when the record is too damaged to say. */
  readonly path: string | null;
  readonly reason: string;
}

/** The records that could be read, sorted by path, and the ones removed because they couldn't. */
export interface ReviewRecordList {
  readonly records: readonly ReviewRecord[];
  readonly dropped: readonly DroppedReviewRecord[];
}

/**
 * The review records of one workspace, one per file with changes to review
 * (`app.review-record`).
 *
 * @example
 * const folders = await workspaceFolders(profile, workspaceRealPath, digest);
 * const records = new ReviewRecords(new FolderDefinitionStore(folders.reviewFolder()), digest);
 * await records.save({ path: "agents/clerk.agent.yaml", baseline, card, seen });
 * const read = await records.read("agents/clerk.agent.yaml"); // { status: "found", record }
 */
export class ReviewRecords {
  private readonly store: DefinitionStore;
  private readonly digest: Digest;
  private readonly layout: FolderLayout;

  /**
   * @param store - the records' own store, holding nothing else; never the workspace's store
   * @param digest - names each record by the SHA-256 of its file's path
   * @param layout - where the folder keeps its items, so a record of a code folder's item reads back
   */
  constructor(store: DefinitionStore, digest: Digest, layout: FolderLayout = "workspace-project") {
    this.store = store;
    this.digest = digest;
    this.layout = layout;
  }

  /** The record of one file. */
  async read(path: string): Promise<ReviewRecordRead> {
    const text = await this.store.read(await reviewRecordPath(path, this.digest, this.layout));
    if (text === null) {
      return { status: "none" };
    }
    const parsed = parseReviewRecord(text, this.layout);
    if (!parsed.ok) {
      return { status: "unreadable", reason: parsed.error };
    }
    if (parsed.value.path !== path) {
      return { status: "unreadable", reason: wrongPlace(parsed.value.path) };
    }
    return { status: "found", record: parsed.value };
  }

  /** Creates or replaces the record of `record.path`. */
  async save(record: ReviewRecord): Promise<void> {
    await this.store.write(
      await reviewRecordPath(record.path, this.digest, this.layout),
      serializeReviewRecord(record),
    );
  }

  /** Removes the record of one file. Removing one that isn't there is not an error. */
  async remove(path: string): Promise<void> {
    await this.store.remove(await reviewRecordPath(path, this.digest, this.layout));
  }

  /**
   * Every record. A record that can't be read, or that sits under another
   * file's name, is removed and listed in `dropped`, so that file's changes
   * become ordinary changes (AI changes 1.9). A file in the store that
   * isn't named like a record is left alone.
   */
  async all(): Promise<ReviewRecordList> {
    const records: ReviewRecord[] = [];
    const dropped: DroppedReviewRecord[] = [];
    for (const recordPath of await this.store.list()) {
      if (!recordName.test(recordPath)) {
        continue;
      }
      const text = await this.store.read(recordPath);
      if (text === null) {
        // Removed since it was listed: nothing to read or drop.
        continue;
      }
      const parsed = parseReviewRecord(text, this.layout);
      if (!parsed.ok) {
        await this.store.remove(recordPath);
        dropped.push({ path: null, reason: parsed.error });
      } else if (
        (await reviewRecordPath(parsed.value.path, this.digest, this.layout)) !== recordPath
      ) {
        await this.store.remove(recordPath);
        dropped.push({ path: null, reason: wrongPlace(parsed.value.path) });
      } else {
        records.push(parsed.value);
      }
    }
    return { records: records.sort(byPath), dropped };
  }

  /**
   * The records of these files, as {@link all} gives them. A file without a
   * record, or inside a reserved `.halonic/` folder, is left out.
   */
  async some(paths: readonly string[]): Promise<ReviewRecordList> {
    const records: ReviewRecord[] = [];
    const dropped: DroppedReviewRecord[] = [];
    for (const path of [...new Set(paths)].sort()) {
      if (isHalonicData(path, this.layout)) {
        continue;
      }
      const read = await this.read(path);
      if (read.status === "found") {
        records.push(read.record);
      } else if (read.status === "unreadable") {
        await this.remove(path);
        dropped.push({ path, reason: read.reason });
      }
    }
    return { records, dropped };
  }
}

/** A record's file name: the 64 hex characters of a SHA-256 and `.json`. */
const recordName = /^[0-9a-f]{64}\.json$/u;

function wrongPlace(path: string): string {
  return `it is about ${JSON.stringify(path)}, which has another record name`;
}

function byPath(one: ReviewRecord, other: ReviewRecord): number {
  if (one.path === other.path) {
    return 0;
  }
  return one.path < other.path ? -1 : 1;
}
