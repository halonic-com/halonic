import { join } from "node:path";
import { FileConfirmerKeys } from "@halonicjs/adapter-fs-node";
import type { ProfileFolder } from "@halonicjs/profile";
import { profileOf } from "../profile-folder.ts";
import type { HostRoute } from "../server/host-server.ts";
import type { ConfirmerKeyResult } from "../stdio/shell-channel.ts";
import { approvalRoutes } from "./approval-routes.ts";
import {
  approvalsFolderName,
  type HostApprovalDesk,
  startHostApprovalDesk,
} from "./host-approval-desk.ts";

/**
 * The host id a signed answer names. One host serves one profile on this computer, so it is
 * fixed: the shell signs for it without asking the host first.
 */
export const localApprovalHostId = "this-computer";

/** The approval desk's routes, and the call that stops its desk with the host. */
export interface HostApprovalRoutes {
  readonly routes: HostRoute[];
  close(): Promise<void>;
}

/**
 * The approval desk's routes for a host with a profile folder (`agent-host.approval-desk-gate`);
 * none without one. The desk starts now, in the background, and each route waits for it, so the
 * host's start doesn't. A desk that fails to start is logged and each route then answers 500.
 *
 * Risky answers, folder trust and instruction trust don't wait on this desk yet: the desktop
 * still confirms in its own dialog until it signs answers (HAL-21572), and turns the gate on then.
 */
export function hostApprovalRoutes(
  profile: ProfileFolder | undefined,
  log: (text: string) => void,
): HostApprovalRoutes {
  if (profile === undefined) return { routes: [], close: async () => {} };
  const started: Promise<HostApprovalDesk> = startHostApprovalDesk(
    profile,
    localApprovalHostId,
    log,
  );
  started.catch((error: unknown) =>
    log(
      `The approval desk didn't start: ${error instanceof Error ? error.message : "an unknown error"}\n`,
    ),
  );
  const routes = approvalRoutes({
    desk: {
      list: async () => (await started).desk.list(),
      answer: async (command) => (await started).desk.answer(command),
    },
    log,
  });
  // A desk that failed to start already stopped its scheduler; its failure is logged above.
  const close = () =>
    started.then(
      (host) => host.close(),
      () => {},
    );
  return { routes, close };
}

/**
 * Keeps the desktop's confirmer key in `<profile>/approvals`, for the shell's start-up channel
 * only (`agent-host.approval-desk-gate`): no route takes a key. The first key wins, so a second
 * one is `taken`; a value that isn't a key, or a failed write, is logged and `refused`. The desk
 * reads the same file on every answer, so it needs no restart.
 */
export function confirmerKeyRegistration(
  profileFolder: string,
  log: (text: string) => void,
): (publicKey: string) => Promise<ConfirmerKeyResult> {
  const keys = new FileConfirmerKeys(join(profileOf(profileFolder).root, approvalsFolderName));
  return async (publicKey) => {
    try {
      return await keys.register(publicKey);
    } catch (error) {
      log(
        `The confirmer key wasn't kept: ${error instanceof Error ? error.message : "an unknown error"}\n`,
      );
      return "refused";
    }
  };
}
