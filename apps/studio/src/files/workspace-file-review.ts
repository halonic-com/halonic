import type { FileReview as ReviewOfFile, ReviewService, ReviewTarget } from "@halonicjs/app";
import type { LineChange } from "@halonicjs/std";
import type {
  FilePartToReview,
  FileReview,
  FileReviewDecision,
  FileReviewHost,
  FileReviewTarget,
} from "@halonicjs/studio-feature-files/api";

/** What {@link WorkspaceFileReview} needs. */
export interface WorkspaceFileReviewParts {
  /** The workspace's review service (`workspace.review`). */
  readonly review: Pick<
    ReviewService,
    "changesIn" | "accept" | "reject" | "restore" | "onDidChange" | "itemsWithChangesToReview"
  >;
}

type Decision = "accept" | "reject";

/** The digest a part target passes back, as the review service named it. */
type Seen = Extract<ReviewTarget, { kind: "part" }>["seen"];

/**
 * The file tab's and Code's changes to review (`files.review`), over the workspace's review
 * service: one part per line change from the file with every open change rejected to the saved
 * file. A file the assistant deleted has no lines to mark, so it counts as none here; its chat
 * card decides it.
 *
 * @example
 * services.provide(FileReviewService, new WorkspaceFileReview({ review }));
 */
export class WorkspaceFileReview implements FileReviewHost {
  readonly #review: WorkspaceFileReviewParts["review"];

  constructor({ review }: WorkspaceFileReviewParts) {
    this.#review = review;
  }

  async changesIn(path: string): Promise<FileReview | null> {
    const found = await this.#review.changesIn(path);
    return found === null || found.deleted ? null : reviewOf(found);
  }

  accept(target: FileReviewTarget): Promise<FileReviewDecision> {
    return this.#decide(target, "accept");
  }

  reject(target: FileReviewTarget): Promise<FileReviewDecision> {
    return this.#decide(target, "reject");
  }

  subscribe(path: string, listener: () => void): () => void {
    return this.#review.onDidChange((paths) => {
      if (paths.includes(path)) listener();
    });
  }

  async filesToReview(): Promise<readonly string[]> {
    const paths: string[] = [];
    // Already sorted by path; a deleted file isn't in the tree, so it isn't counted either.
    for (const { path } of await this.#review.itemsWithChangesToReview()) {
      if ((await this.changesIn(path)) !== null) paths.push(path);
    }
    return paths;
  }

  subscribeAll(listener: () => void): () => void {
    return this.#review.onDidChange(() => listener());
  }

  async #decide(target: FileReviewTarget, decision: Decision): Promise<FileReviewDecision> {
    const reviewTarget = reviewTargetOf(target);
    // A review this service didn't give can't be current.
    if (reviewTarget === undefined) return { status: "stale" };
    const outcome = await this.#review[decision](reviewTarget);
    // A part can always be decided apart from the rest, so `cant-separate` can't come back; were
    // it to, the review is read again as for `stale`.
    if (outcome.status !== "done") return { status: "stale" };
    if (outcome.held.includes(reviewTarget.path)) return { status: "held" };
    const { step } = outcome;
    return {
      status: "done",
      undo: async () => {
        const undone = await this.#review.restore(step, "before");
        return undone.status === "done" && undone.held.length > 0 ? "held" : "done";
      },
    };
  }
}

/** The service's target for a decision, or `undefined` for a part whose `seen` it never gave. */
function reviewTargetOf(
  target: FileReviewTarget,
): Extract<ReviewTarget, { path: string }> | undefined {
  if (target.kind === "file") return { kind: "file", path: target.path };
  const { review, part } = target;
  if (!isSeen(review.seen)) return undefined;
  return { kind: "part", path: review.path, part, seen: review.seen };
}

function isSeen(seen: string): seen is Seen {
  return seen === "absent" || seen.startsWith("sha256:");
}

function reviewOf(found: ReviewOfFile): FileReview {
  return {
    path: found.path,
    created: found.baseline === null,
    parts: found.parts.map(partOf),
    seen: found.seen,
  };
}

/** A line change as the editor marks it: 1-based, and the removed lines without their newline. */
function partOf(change: LineChange): FilePartToReview {
  return {
    line: change.afterStart + 1,
    added: change.added.length,
    removed: change.removed.map((line) => line.replace(/\r?\n$/u, "")),
  };
}
