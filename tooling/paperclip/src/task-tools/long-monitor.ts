import type { PrStatus } from "../pr-tools/pr-status.ts";
import type { MonitorRequest } from "./next-step.ts";

/**
 * The long-monitor guard of `set_next_step` (HAL-21742). A monitor of 6 hours
 * or more on in_progress work only fits a pull request that waits for nothing
 * but the merge queue. While it still waits for a person (no approval, red or
 * pending `ci-ok`, a conflict, a failed gate), the monitor is capped to an
 * hour and the agent is told to hand the task on instead. Pure, so tests need
 * no host.
 */

export const longMonitorLimits = {
  /** From this many minutes on, a monitor is long. */
  longMinutes: 6 * 60,
  /** What a long monitor on a held pull request becomes. */
  cappedMinutes: 60,
} as const;

/** A pull request a monitor's `ref` names. */
export interface PrRef {
  readonly repo: string;
  readonly number: number;
}

/** The pull request in a ref such as `halonic-com/halonic#5486`; undefined for any other ref. */
export function prOfRef(ref: string): PrRef | undefined {
  const match = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(ref.trim());
  if (match === null) {
    return undefined;
  }
  return { repo: match[1] as string, number: Number(match[2]) };
}

/** The parts of `pr_status` the guard reads. */
export type PrClearFacts = Pick<
  PrStatus,
  "state" | "draft" | "ciOk" | "mergeable" | "approvedOnHead" | "requiredWorkflows" | "inQueue"
>;

/**
 * Why the pull request still waits for a person, or undefined when only the
 * merge queue is left: approved on the head, `ci-ok` green, no conflict and
 * the gate's other workflows passed. A merged or queued one is clear too.
 */
export function prHold(pr: PrClearFacts): string | undefined {
  if (pr.state === "merged" || pr.inQueue) {
    return undefined;
  }
  if (pr.state === "closed") {
    return "it is closed";
  }
  if (pr.draft) {
    return "it is a draft";
  }
  if (!pr.approvedOnHead) {
    return "it has no approval on its head";
  }
  if (pr.ciOk !== "success") {
    return `ci-ok is ${pr.ciOk}`;
  }
  if (pr.mergeable === "conflict") {
    return "it conflicts with its base";
  }
  if (pr.requiredWorkflows.length > 0) {
    return `the gate says ${pr.requiredWorkflows.join(", ")}`;
  }
  return undefined;
}

/** Reads why a pull request is held (undefined when clear); throws when it can't be read. */
export type ReadPrHold = (companyId: string, pr: PrRef) => Promise<string | undefined>;

/** The monitor to set, and the note that leads the answer when it was capped. */
export interface GuardedMonitor {
  readonly monitor: MonitorRequest;
  readonly note: string;
}

/**
 * The monitor as the guard lets it through. A short monitor, or one whose ref
 * names no pull request, passes unread. A long one on a held pull request, or
 * one whose status can't be read, is capped to an hour.
 */
export async function guardLongMonitor(
  monitor: MonitorRequest,
  companyId: string,
  readHold: ReadPrHold | undefined,
): Promise<GuardedMonitor> {
  const pr = prOfRef(monitor.ref);
  if (
    monitor.inMinutes < longMonitorLimits.longMinutes ||
    pr === undefined ||
    readHold === undefined
  ) {
    return { monitor, note: "" };
  }
  let hold: string | undefined;
  try {
    hold = await readHold(companyId, pr);
  } catch (error) {
    hold = `its status could not be read (${error instanceof Error ? error.message : String(error)})`;
  }
  if (hold === undefined) {
    return { monitor, note: "" };
  }
  const minutes = longMonitorLimits.cappedMinutes;
  return {
    monitor: { ...monitor, inMinutes: minutes },
    note:
      `Monitor capped from ${monitor.inMinutes} to ${minutes} min: ${monitor.ref} is not approved and clear (${hold}). ` +
      "A long monitor fits only a PR that waits for the merge queue alone: hand the task to the person the Merger or the review names instead (finish_run with handoff). ",
  };
}
