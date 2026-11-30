import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { FileConfirmerKeys, FileOpenApprovals } from "@halonicjs/adapter-fs-node";
import { MemoryRecordStore } from "@halonicjs/adapter-memory";
import { NodeScheduler, type SetTimer } from "@halonicjs/adapter-scheduler-node";
import { systemSetTimer } from "@halonicjs/adapter-scheduler-node/node";
import { ApprovalDesk } from "@halonicjs/app";
import type { ProfileFolder } from "@halonicjs/profile";
import { systemClock } from "@halonicjs/std";

/** The profile folder the open approvals and the confirmer's key are kept in. */
export const approvalsFolderName = "approvals";

/** The host's approval desk and the one key it trusts. */
export interface HostApprovalDesk {
  desk: ApprovalDesk;
  /** Only the shell's start-up channel may register a key; the first one wins. */
  keys: FileConfirmerKeys;
  /** Stops the deadlines' scheduler, whose wake-up would otherwise keep the host running. */
  close(): Promise<void>;
}

/**
 * The approval desk of a host with a profile folder (`agent-host.approval-desk-gate`): open
 * approvals and the confirmer's key in `<profile>/approvals`, outside every workspace, and each
 * approval's deadline on a scheduler of its own. Approvals left open by an earlier start are
 * declined before this resolves. Timers live in memory: after a restart nothing waits on them.
 * `setTimer` is the system's; tests pass their own to watch the desk's wake-up.
 */
export async function startHostApprovalDesk(
  profile: ProfileFolder,
  hostId: string,
  log: (text: string) => void,
  setTimer: SetTimer = systemSetTimer,
): Promise<HostApprovalDesk> {
  const folder = join(profile.root, approvalsFolderName);
  const keys = new FileConfirmerKeys(folder);
  let desk: ApprovalDesk | undefined;
  const scheduler = new NodeScheduler(
    {
      onTimer: async (timer) => desk?.onTimer(timer),
      onTick: async () => {},
    },
    {
      store: new MemoryRecordStore(),
      clock: systemClock,
      setTimer,
      reportError: (error) => log(`Approval deadline failed: ${describe(error)}\n`),
    },
  );
  desk = new ApprovalDesk({
    open: new FileOpenApprovals(folder),
    keys,
    scheduler,
    hostId,
    newId: randomUUID,
    now: () => systemClock.now(),
    onListenerError: (error) => log(`An approval listener failed: ${describe(error)}\n`),
  });
  try {
    await desk.start();
  } catch (error) {
    // The scheduler armed its wake-up when it was made; left open, it keeps the host running.
    await scheduler.close();
    throw error;
  }
  return { desk, keys, close: () => scheduler.close() };
}

/** The error's name and message, never a key. */
function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : "an unknown error";
}
