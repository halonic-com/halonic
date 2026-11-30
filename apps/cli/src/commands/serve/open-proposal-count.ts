import type { ProfileEnvironment } from "@halonicjs/profile";
import { openLocalProposals } from "../../local-proposals.ts";

/**
 * How many run proposals of the served workspace are still open, for the
 * server's waiting list (requirement `inbox.proposals-elsewhere-open`): a
 * served window or a phone shows that changes wait in the desktop app only
 * when there is one. The list leaves settled proposals out, so only open ones count.
 *
 * @param workspaceRoot the served workspace's folder
 * @param profile where the profile folder is, which holds the proposals
 */
export function workspaceOpenProposalCount(
  workspaceRoot: string,
  profile: ProfileEnvironment,
): () => Promise<number> {
  return async () => {
    // Opened at every request, so a proposal a run just left, or one just decided, counts at once.
    const { proposals, close } = await openLocalProposals(workspaceRoot, { profile });
    try {
      return (await proposals.list()).length;
    } finally {
      await close();
    }
  };
}
