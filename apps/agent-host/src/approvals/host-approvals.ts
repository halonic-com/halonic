import type { ProfileFolder } from "@halonicjs/profile";
import type { HostRoute } from "../server/host-server.ts";
import { approvalRoutes } from "./approval-routes.ts";
import { type HostApprovalDesk, startHostApprovalDesk } from "./host-approval-desk.ts";

/**
 * The host id a signed answer names. One host serves one profile on this computer, so it is
 * fixed: the shell signs for it without asking the host first.
 */
export const localApprovalHostId = "this-computer";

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
): HostRoute[] {
  if (profile === undefined) return [];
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
  return approvalRoutes({
    desk: {
      list: async () => (await started).desk.list(),
      answer: async (command) => (await started).desk.answer(command),
    },
    log,
  });
}
