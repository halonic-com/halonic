// The deploy's check of what cloud runs copy into `/work` (requirement
// `deploy.work-files-check`): each Claude Code agent's working folder, chosen by the same rule
// the runtime copies with. The deployer may see file names, so a refusal names the largest
// files and the warnings name what is left out; a run's user never sees either.

import {
  chooseWorkFiles,
  overCapMessage,
  type SnapshotFileSize,
  workFilesOverCap,
} from "@halonicjs/adapter-cloudflare-storage";
import { defaultWorkingFolder } from "@halonicjs/format";
import { isPrivateWorkspacePath } from "@halonicjs/ports";
import { filesOf, loadWorkspace } from "@halonicjs/workspace";
import { DeployError } from "./errors.ts";
import { FilesSource } from "./write-workspace-snapshot.ts";

/** How many of the largest files a refusal names. */
const largestNamed = 3;

/**
 * The harnesses the Worker runs, so the only ones whose runs copy `/work`. An agent on another
 * harness can't run on the Worker, so its folder is never copied and isn't checked.
 */
const workerHarnesses: ReadonlySet<string> = new Set(["claude-code"]);

/** The working folders of the agents whose cloud runs copy `/work`, once each and sorted. */
function copiedWorkingFolders(workspace: Awaited<ReturnType<typeof loadWorkspace>>): string[] {
  const folders = new Set<string>();
  for (const { value: agent } of filesOf(workspace, "agent")) {
    if (agent.harness === undefined || !workerHarnesses.has(agent.harness)) continue;
    folders.add(agent.workingFolder ?? defaultWorkingFolder(agent.id));
  }
  return [...folders].sort();
}

/**
 * Checks each harness agent's working folder in the snapshot's `files` against the `/work`
 * copy's caps, before the deploy creates anything.
 *
 * @returns one warning for each folder that has files the copy leaves out, naming them
 * @throws DeployError `work-files-over-cap` when a folder is over the caps, naming its largest files
 *
 * @example
 * const warnings = await checkWorkFiles(files); // ["files/agents/writer: cloud runs don't copy …/.drafts.md."]
 */
export async function checkWorkFiles(files: Readonly<Record<string, string>>): Promise<string[]> {
  const workspace = await loadWorkspace(new FilesSource(files));
  // Only what the snapshot keeps: a private path never reaches the bucket, so no run copies it.
  const paths = Object.keys(files).filter((path) => !isPrivateWorkspacePath(path));
  const encoder = new TextEncoder();
  const warnings: string[] = [];
  for (const folder of copiedWorkingFolders(workspace)) {
    const choice = chooseWorkFiles(paths, folder);
    const sizes: SnapshotFileSize[] = choice.files.map((file) => ({
      path: file.path,
      bytes: encoder.encode(files[file.path] ?? "").byteLength,
    }));
    const over = workFilesOverCap(sizes);
    if (over !== null) {
      const largest = [...sizes]
        .sort((left, right) => right.bytes - left.bytes)
        .slice(0, largestNamed)
        .map((file) => `${file.path} (${file.bytes} bytes)`);
      throw new DeployError(
        "work-files-over-cap",
        `${folder}: ${overCapMessage(over)} Largest: ${largest.join(", ")}.`,
      );
    }
    if (choice.leftOut.length > 0) {
      warnings.push(
        `${folder}: cloud runs don't copy these files into /work: ${choice.leftOut.join(", ")}.`,
      );
    }
  }
  return warnings;
}
