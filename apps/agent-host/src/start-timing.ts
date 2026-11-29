// How long the executable's start took, by step (HAL-21482). main.ts measures
// the times before the host module is loaded; the host writes them, and only
// when it serves: a command's answer, such as a sandbox check's, which the
// Windows installer shows people, never carries them.
import { messagingOnlyArgument } from "./messaging-only.ts";

/** How long the start's steps took, as main.ts measured them. */
export interface StartTimes {
  /** Checking or unpacking the payload folder and removing old ones. */
  readonly payloadCheckMs: number;
  /** `digests` when an earlier launch's folder had every digest, `unpacked` when this launch unpacked. */
  readonly held: "digests" | "unpacked";
  /** Loading the host module from the payload. */
  readonly moduleLoadMs: number;
}

/**
 * The line the host writes to stderr, which the shell keeps in `shell.log`
 * under its source (`agent host` or `engine`): step names and whole
 * milliseconds only, for the open-timings summary.
 */
export function timingLine(times: StartTimes): string {
  const payloadCheck = Math.round(times.payloadCheckMs);
  const moduleLoad = Math.round(times.moduleLoadMs);
  return `timings: payload check ${payloadCheck} ms (${times.held}), module load ${moduleLoad} ms`;
}

/** True when a command in `args` serves, as the engine or messaging-only; the full host serves when no command answers. */
export function servesAsRole(args: readonly string[]): boolean {
  return args.includes("--engine") || args.includes(messagingOnlyArgument);
}
