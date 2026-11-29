// The Callout a setup's or removal's outcome shows in Settings › Agent sandbox, split from
// sandbox-state.ts to keep it short (HAL-20593).
import type { SandboxOutcome, SandboxResult, SandboxView } from "./sandbox-state.ts";
import * as text from "./sandbox-text.ts";

/** The line of the Callout an outcome shows, as the section says it once (HAL-15091). */
export function outcomeLine(outcome: SandboxOutcome): string {
  return calloutFor(outcome).line;
}

/** The failure Callout for an outcome, or the note for a removal that worked (HAL-15091). */
export function calloutFor(outcome: SandboxResult): NonNullable<SandboxView["callout"]> {
  if (outcome.kind === "remove") {
    switch (outcome.how) {
      case "removed":
        return { line: text.removedLine(outcome.keptAccess), action: null, note: true };
      case "cancelled":
        return { line: text.REMOVE_DENIED, action: null };
      case "timed-out":
        return { line: text.REMOVE_TOOK_TOO_LONG, action: null };
      case "still-running":
        return { line: text.REMOVE_STILL_RUNNING, action: null, note: true };
      case "failed":
        return {
          line: text.removeFailed(outcome.reason),
          action: outcome.details === undefined ? null : "copy-details",
        };
      case "in-use":
        return { line: text.removeInUse(outcome.runs), action: null };
    }
  }
  switch (outcome.how) {
    case "cancelled":
      return { line: text.DENIED, action: "try-again" };
    case "timed-out":
      return {
        line: outcome.repairing ? text.REPAIR_TOOK_TOO_LONG : text.TOOK_TOO_LONG,
        action: "try-again",
      };
    case "still-running":
      return {
        line: outcome.repairing ? text.REPAIR_STILL_RUNNING : text.STILL_RUNNING,
        action: "try-again",
        note: true,
      };
    case "failed":
      return {
        line: text.failedSetUp(outcome.reason),
        action: outcome.details === undefined ? "try-again" : "copy-details",
      };
    case "check_failed":
      return { line: text.failedCheck(outcome.reason), action: "try-again" };
  }
}
