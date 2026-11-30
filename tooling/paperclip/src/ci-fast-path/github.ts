import { fileAt } from "../pr-tools/manifests.ts";
import type { GitHubGet } from "../pr-watcher/github.ts";
import type { ReadRepoFile } from "./report.ts";

/**
 * The `ci_fast_path` tool's reader (HAL-17911): a repo's files at a branch or
 * commit through GitHub's contents API, so the tool reports on a repo without
 * a checkout.
 */

/** Reads files of `repo` at `ref`; a file GitHub answers 404 for is missing, any other error throws. */
export function gitHubRepoFiles(get: GitHubGet, repo: string, ref: string): ReadRepoFile {
  return async (path) => {
    try {
      return await fileAt(get, repo, path, ref);
    } catch (error) {
      if (/ answered 404\b/.test((error as Error).message)) return undefined;
      throw error;
    }
  };
}
