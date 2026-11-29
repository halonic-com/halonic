import type { MessagingId } from "./agent-messaging.ts";
import type { AsOf } from "./team-status.ts";

/** Where one step of a run is: going now, ended, or ended with a failure. */
export type TeamRunStepState = "running" | "done" | "failed";

/**
 * One piece of a shown command: text as the source wrote it, or a value
 * the source or our own pass hid, which a screen shows as `•••`.
 */
export type TeamRunCommandPart = { text: string; hidden?: never } | { hidden: true; text?: never };

/**
 * The fixed label of a step that used a tool other than the terminal. Only
 * the tool's kind: never its arguments, which can hold a file's contents.
 */
export type TeamRunToolLabel =
  | "read-file"
  | "edited-file"
  | "searched-files"
  | "read-task"
  | "updated-task"
  | "used-github"
  | "asked-helper"
  | "used-tool";

/**
 * One step of a run (requirement `ports.team-run-steps`). Never a command's
 * output, an error text or the agent's chat replies.
 */
export type TeamRunStep =
  | {
      kind: "command";
      /** When the step started. */
      at: string;
      state: TeamRunStepState;
      /** The command, shortened and with known secret formats hidden. */
      command: readonly TeamRunCommandPart[];
      /**
       * The agent's one-line reason, when it gave one, checked like the
       * command, so a value the check hid stays a hidden part.
       */
      reason?: readonly TeamRunCommandPart[];
    }
  | {
      /** A command the source's own check wasn't sure about: shown as "Ran a command". */
      kind: "hidden-command";
      at: string;
      state: TeamRunStepState;
    }
  | {
      kind: "tool";
      at: string;
      state: TeamRunStepState;
      label: TeamRunToolLabel;
      /** How many steps in a row used this label, such as 4 for "Read 4 files". */
      count: number;
    }
  | {
      /** What the agent shared of its thinking in one turn, checked like a command. */
      kind: "thinking";
      at: string;
      text: readonly TeamRunCommandPart[];
    };

/** Which run's steps to read. */
export interface TeamRunStepsQuery {
  source: MessagingId;
  run: MessagingId;
  /** At most this many of the newest steps; the source's own cap when left out or larger. */
  limit?: number;
}

/** One run's steps, oldest first. */
export interface TeamRunSteps extends AsOf {
  source: MessagingId;
  run: MessagingId;
  /** False when the run's agent writes its log in a format the source can't read. */
  readable: boolean;
  /** The newest steps, at most the source's cap, oldest first. */
  steps: readonly TeamRunStep[];
  /** How many steps the run has in all; more than `steps.length` when older ones were left out. */
  total: number;
}
