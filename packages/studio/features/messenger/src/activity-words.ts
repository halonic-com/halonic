import type { PullRequestState, TeamRunToolLabel, WorkState } from "@halonicjs/ports";
import type { RunOutcome } from "./activity.ts";

/**
 * The activity panel's words, as the board approved them on HAL-18558 (the activity-panel
 * document, revision 3, and its mockup). A pull request's state uses the Team app's approved
 * words, without their marks.
 */
export const activityWords = {
  /** The panel's landmark and heading: "Chief's activity". */
  title: (name: string) => `${name}'s activity`,
  /**
   * A channel's panel heading while it lists its agents: "Activity in Launch". A channel's title
   * is free text, not a name, so it takes no 's (Noah's copy check, HAL-19933).
   */
  activityIn: (channel: string) => `Activity in ${channel}`,
  /** The chat header's button: its tooltip, and its name while the agent works. */
  button: "Activity (Ctrl+I)",
  /** The header button's name while the agent works: the panel's heading, "…, working". */
  buttonWorking: (title: string) => `${title}, working`,
  close: "Close activity",
  /** A narrow window's way back from the panel to the chat: "‹ Chief", named "Back to Chief". */
  backTo: (name: string) => `Back to ${name}`,
  /** On the chat's working line while the panel is closed. */
  show: "Show activity",
  working: "Working",
  /** A channel's line for an agent at work: "Liam · Working on HAL-18592". */
  workingOn: (task: string) => `Working on ${task}`,
  /** An agent's view in a channel's panel goes back to the channel's list: "‹ Channel". */
  channel: "Channel",
  /** Holds the visible word "Channel", as WCAG 2.5.3 asks (HAL-19933). */
  backToChannel: "Back to the channel",
  forMinutes: (minutes: number) => `for ${duration(minutes)}`,
  lastActivityNow: "Last activity just now",
  lastActivity: (minutes: number) => `Last activity ${duration(minutes)} ago`,
  starting: "Starting",
  queuedAt: (time: string) => `queued at ${time}`,
  idle: "Idle",
  finished: (time: string) => `finished ${time}`,
  lastRunEnded: (time: string) => `last run ended ${time}`,
  next: "Next",
  earlierToday: "Earlier today",
  /** A run's start and length in **Earlier today**: "11:02 · 9 min". */
  startedFor: (time: string, minutes: number) => `${time} · ${duration(minutes)}`,
  /** Read out once when a run starts or ends, in the page's status region. */
  announceStarted: (name: string, task: string) => `${name} started: ${task}`,
  announceFinished: (name: string, task: string) => `${name} finished: ${task}`,
  workState: {
    todo: "To do",
    "in-progress": "In progress",
    "in-review": "In review",
    blocked: "Blocked",
    done: "Done",
    cancelled: "Cancelled",
    other: "",
  } satisfies Record<WorkState, string>,
  stoppedWithError: "Stopped with an error",
  task: "Task",
  lastRun: "Last run",
  pullRequests: "Pull requests",
  thisChat: "This chat",
  answeringYou: "Answering you",
  /** The task card's state chip while its run goes, as on the mockup. */
  inProgress: "In progress",
  started: (time: string) => `Started ${time}`,
  run: (id: string) => `run ${id}`,
  /** A finished run's times: "14:02–14:09 · 7 min". */
  ran: (from: string, to: string, minutes: number) => `${from}–${to} · ${duration(minutes)}`,
  outcome: { done: "Done", failed: "Failed", stopped: "Stopped" } satisfies Record<
    RunOutcome,
    string
  >,
  /** The Messenger's own failed-read words (design review HAL-18481, improvement 3). */
  cantRead: (name: string) => `Couldn't read ${name}'s activity`,
  /** A channel's failed read; a channel's title takes no 's (Noah's design check, HAL-20156). */
  cantReadIn: (channel: string) => `Couldn't read the activity in ${channel}`,
  tryAgain: "Try again",
  /**
   * Commands and thinking (HAL-18568 revision 1). No word here says "safe", "secure", "redacted"
   * or "secrets removed": the panel shows what it shows, and promises nothing about what it hid
   * (Julian's rule 7).
   */
  steps: {
    title: "Commands and thinking",
    /** The preview's way into the list: "All 11 steps ›". */
    all: (count: number) => `All ${count} ${count === 1 ? "step" : "steps"}`,
    /** The **Last run** card's way into the list: "Commands and thinking · 11 steps ›". */
    ofLastRun: (count: number) =>
      `Commands and thinking · ${count} ${count === 1 ? "step" : "steps"}`,
    /** The list's way back to the panel: "‹ Activity". */
    back: "Activity",
    backName: "Back to the activity",
    /** The list's label for screen readers: "Commands and thinking, run 3f9c2a". */
    listLabel: (run: string) => `Commands and thinking, run ${run}`,
    /** Back to the newest step once the person scrolled up the list (P6.3), as in the chat. */
    jumpToNewest: "Jump to newest",
    running: "Running",
    failed: "Failed",
    ranACommand: "Ran a command",
    thinking: "Thinking",
    showAll: "Show all",
    /** A masked value's tooltip; the value shows as •••. */
    hidden: "Hidden",
    noSteps: "No steps yet.",
    noThinking: "No thinking shared in this run.",
    /**
     * An agent that doesn't run on ACPX. "Open run shows them in Paperclip." waits for the run's
     * web link (HAL-18719), so it isn't shown yet (Nina's words check, HAL-18567).
     */
    otherAgent: "This agent's commands can't be shown here.",
    cantRead: "Couldn't read the commands.",
    tool: {
      "read-file": (count: number) => (count === 1 ? "Read a file" : `Read ${count} files`),
      "edited-file": (count: number) => (count === 1 ? "Edited a file" : `Edited ${count} files`),
      "searched-files": () => "Searched the files",
      // Repeats show their count, as the file labels do (Nina's words check, HAL-21856).
      "read-task": (count: number) =>
        count === 1 ? "Read a Paperclip task" : `Read ${count} Paperclip tasks`,
      "updated-task": (count: number) =>
        count === 1 ? "Updated a Paperclip task" : `Updated ${count} Paperclip tasks`,
      "used-github": () => "Used GitHub",
      "asked-helper": () => "Asked a helper agent",
      "used-tool": () => "Used a tool",
    } satisfies Record<TeamRunToolLabel, (count: number) => string>,
  },
  pullRequestState: {
    draft: "Draft",
    "waiting-for-review": "Waiting for review",
    "changes-requested": "Changes requested",
    approved: "Approved",
    "approval-outdated": "Approval out of date",
    "in-queue": "In the queue",
    failing: "Failing",
    conflicting: "Conflicting",
    dequeued: "Taken out of the queue",
    merged: "Merged",
    closed: "Closed",
    other: "",
  } satisfies Record<PullRequestState, string>,
} as const;

/** "7 min", or "1 h 20 min" from an hour on. */
function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  const hours = `${Math.floor(minutes / 60)} h`;
  return rest === 0 ? hours : `${hours} ${rest} min`;
}
