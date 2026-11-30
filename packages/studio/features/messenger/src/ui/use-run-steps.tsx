import type { TeamRunSteps } from "@halonicjs/ports";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ActivityTask } from "../activity.ts";
import type { Messenger } from "../messenger.ts";

/** How often a running run's steps are read while the panel shows them (HAL-18568: every 2–5 s). */
const readStepsEveryMs = 3_000;

/** What the reads of one run's steps brought, and whether the newest read failed. */
export interface StepsRead {
  /** None before the first answer; a run no source knows comes back with no steps. */
  readonly steps: TeamRunSteps | undefined;
  readonly failure: unknown;
  readonly readNow: () => void;
}

/**
 * One run's commands and thinking (`messenger.activity-steps`): read as the panel shows the run,
 * then every 3 seconds while it runs; an ended run's steps are read once. The hook lives inside
 * the open panel only, so nothing is read for this section while the panel is closed, and the
 * steps are held in this component's memory only: never stored, logged or sent anywhere (Julian's
 * rule 4). A failed read keeps what was read last. While a read is still going, a tick starts no
 * other, so a slow source doesn't pile reads up behind it (HAL-18567 review).
 */
export function useRunSteps(
  messenger: Messenger,
  task: ActivityTask | undefined,
  running: boolean,
): StepsRead {
  const readSteps = messenger.activity?.runSteps;
  const source = task?.source;
  const run = task?.runId;
  const [steps, setSteps] = useState<TeamRunSteps | undefined>(undefined);
  const [failure, setFailure] = useState<unknown>(undefined);
  // Counts the reads, so an answer that lands after a newer read's never shows.
  const reads = useRef(0);
  const reading = useRef(false);
  const readNow = useCallback(() => {
    if (readSteps === undefined || source === undefined || run === undefined) return;
    reads.current += 1;
    const thisRead = reads.current;
    reading.current = true;
    readSteps
      .call(messenger.activity, { source, run })
      .then(
        (answer) => {
          if (thisRead !== reads.current) return;
          setSteps(answer ?? noSteps(source, run, messenger.now()));
          setFailure(undefined);
        },
        (error: unknown) => {
          console.error("The Messenger couldn't read the run's commands:", error);
          if (thisRead === reads.current) setFailure(error);
        },
      )
      .finally(() => {
        // Only the newest read clears the flag: an older read that ends late must not let a tick
        // start a second read while the newest is still going.
        if (thisRead === reads.current) reading.current = false;
      });
  }, [messenger, readSteps, source, run]);

  useEffect(() => {
    // Another run's steps never show under this one.
    setSteps(undefined);
    setFailure(undefined);
  }, [source, run]);

  useEffect(() => {
    readNow();
    if (!running) return;
    const every = setInterval(() => {
      if (!reading.current) readNow();
    }, readStepsEveryMs);
    return () => clearInterval(every);
  }, [readNow, running]);
  return { steps, failure, readNow };
}

/** What a run no source knows shows: no steps, so the panel says "No steps yet.". */
function noSteps(source: string, run: string, now: Date): TeamRunSteps {
  return { source, run, asOf: now.toISOString(), readable: true, steps: [], total: 0 };
}
