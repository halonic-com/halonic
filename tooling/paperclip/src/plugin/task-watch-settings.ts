/**
 * Settings of the task watchers that moved from watch.py (HAL-18281): where
 * `stuck` and runaway reports go, their thresholds, and where a repository
 * the reader can't reach is reported. Thresholds are settings, so the board
 * changes them without a code change. Next to the manifest, which declares them.
 */

/** The `stuck` threshold's default: hours with no run, comment or status change. */
export const defaultStuckHours = 6;

/**
 * The runaway rule's default limit of runs on one task in 24 hours. A
 * builder on a 15-minute heartbeat does 25–30 runs a day on its task
 * without anything being wrong (HAL-17601), so the limit sits above that.
 */
export const defaultRunawayRunsPerDay = 32;

/** The task watchers' settings, from the plugin config. */
export interface TaskWatchSettings {
  /** The Improvements task, where `stuck` and runaway tasks are reported, by id; empty: they only log. */
  readonly improvementsTask: string;
  /** Hours with no run, comment or status change before a task in progress is stuck. */
  readonly stuckHours: number;
  /** More runs than this on one task in 24 hours is a runaway. */
  readonly runawayRunsPerDay: number;
  /** The task a project's repository the reader App can't reach is reported on (HAL-16007), by id; empty: only logs. */
  readonly readerAlertTask: string;
}

function text(config: Readonly<Record<string, unknown>>, name: string): string {
  const value = config[name];
  return typeof value === "string" ? value.trim() : "";
}

function positive(config: Readonly<Record<string, unknown>>, name: string, fallback: number) {
  const value = config[name];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Reads the settings; a missing or odd value falls back to its default. */
export function readTaskWatchSettings(
  config: Readonly<Record<string, unknown>>,
): TaskWatchSettings {
  return {
    improvementsTask: text(config, "improvementsTask"),
    stuckHours: positive(config, "stuckHours", defaultStuckHours),
    runawayRunsPerDay: positive(config, "runawayRunsPerDay", defaultRunawayRunsPerDay),
    readerAlertTask: text(config, "readerAlertTask"),
  };
}

export const taskWatchConfigProperties = {
  improvementsTask: {
    type: "string",
    title: "Improvements task",
    description:
      "The id of the Improvements task, where a task stuck in progress and a runaway task are each reported once (HAL-18281). Empty: they only log.",
  },
  stuckHours: {
    type: "number",
    title: "Stuck after (hours)",
    description:
      "A task in progress with no run, comment or status change for this many hours, no open pull request and no open blocker is stuck.",
    default: defaultStuckHours,
    minimum: 1,
  },
  runawayRunsPerDay: {
    type: "integer",
    title: "Runaway above (runs a day)",
    description:
      "More runs than this on one task in 24 hours is reported as a runaway. A builder on a 15-minute heartbeat does 25–30 (HAL-17601).",
    default: defaultRunawayRunsPerDay,
    minimum: 1,
  },
  readerAlertTask: {
    type: "string",
    title: "Reader App alert task",
    description:
      "The id of the task (HAL-16007) where a project's repository the read-only GitHub App can't reach is reported, once per repository. Empty: it only logs.",
  },
} as const;
