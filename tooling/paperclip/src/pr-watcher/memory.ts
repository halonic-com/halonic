import { recentCommentCount } from "./close-guards.ts";
import type { Memory } from "./decide.ts";
import type { CommentRow } from "./paperclip.ts";
import { queueRequestsOf } from "./unneeded-rebase.ts";

/**
 * What the watcher remembers about a task, read from its comments: the
 * markers of what it reported, the author's hold line and when the author
 * and anyone else last wrote. Rules only, no I/O.
 */

/** The memory of a task whose comments weren't read. */
export const emptyMemory: Memory = {
  reported: new Set<string>(),
  seenUntil: undefined,
  heldAt: undefined,
  lastCommentAt: undefined,
};

const markerPattern = /<!-- pr-watcher: (.+?) -->/g;

/** The line an author puts in a task comment to keep the task open after a merge. */
const holdPattern = /^[ \t]*PR watcher: more PRs to come[ \t.]*$/im;

/** The line an author of a security or release pull request puts in a task comment: its review has a task of its own. */
const ownReviewPattern = /^[ \t]*PR watcher: own review task[ \t.]*$/im;

/** The line an author puts in a task comment when its pull request moved to another task (HAL-18284). */
const movedPattern = /^[ \t]*PR watcher: moved to (HAL-\d+)[ \t.]*$/im;

/**
 * The whole body of the comment Paperclip posts as an agent when its run
 * ends on a provider limit or is cancelled (HAL-22581). The agent wrote
 * nothing: it is no reply, no hold line and no comment after a merge.
 */
const runEndPattern = /^\s*(?:ACP agent reported a terminal limit failure\.|cancelled)\s*$/i;

/** Paperclip's note that an agent's run ended, posted as that agent. */
function isRunEnd(comment: CommentRow): boolean {
  return comment.authorAgentId !== null && runEndPattern.test(comment.body);
}

/**
 * A comment the watcher wrote. The host stores no plugin id on a plugin's
 * comment, so it is one with neither an agent nor a user as author that
 * starts with the watcher's name.
 */
export function isSelf(comment: CommentRow): boolean {
  return (
    comment.authorAgentId === null &&
    comment.authorUserId === null &&
    comment.body.startsWith("PR watcher:")
  );
}

/** When the newest of these comments was written. */
function newestAt(comments: readonly CommentRow[]): string | undefined {
  return comments.reduce<string | undefined>(
    (newest, comment) =>
      newest === undefined || comment.createdAt > newest ? comment.createdAt : newest,
    undefined,
  );
}

/** What the watcher reported before, from its own comments and the author's. */
export function readMemory(allComments: readonly CommentRow[], ownerId: string): Memory {
  const comments = allComments.filter((comment) => !isRunEnd(comment));
  const reported = new Set<string>();
  let seenUntil: string | undefined;
  for (const comment of comments) {
    const self = isSelf(comment);
    if (self) {
      for (const match of comment.body.matchAll(markerPattern)) {
        reported.add(match[1] ?? "");
      }
    }
    const counts = self || comment.authorAgentId === ownerId;
    if (counts && (seenUntil === undefined || comment.createdAt > seenUntil)) {
      seenUntil = comment.createdAt;
    }
  }
  const authors = comments.filter((comment) => comment.authorAgentId === ownerId);
  const authorLast = authors.reduce<CommentRow | undefined>(
    (newest, comment) =>
      newest === undefined || comment.createdAt > newest.createdAt ? comment : newest,
    undefined,
  );
  const others = comments.filter((comment) => !isSelf(comment));
  return {
    reported,
    seenUntil,
    heldAt: holdPattern.test(authorLast?.body ?? "") ? authorLast?.createdAt : undefined,
    ownReview: ownReviewPattern.test(authorLast?.body ?? ""),
    authorLastAt: newestAt(authors),
    lastCommentAt: newestAt(others),
    queueRequests: queueRequestsOf(others.map(({ body }) => body)),
    ...textGuards(others, authorLast),
  };
}

/** The newest comments for the text guard, and the task the author's newest comment moved the work to (HAL-18284). */
function textGuards(
  others: readonly CommentRow[],
  authorLast: CommentRow | undefined,
): Pick<Memory, "recentComments" | "movedTo"> {
  const moved = movedPattern.exec(authorLast?.body ?? "")?.[1];
  return {
    recentComments: others
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, recentCommentCount)
      .map(({ body }) => body),
    ...(moved === undefined ? {} : { movedTo: moved.toUpperCase() }),
  };
}
