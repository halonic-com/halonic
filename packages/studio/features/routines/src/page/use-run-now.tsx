import { type EarlyPress, useEarlyPress } from "@halonicjs/studio-feature-runs/api";
import { useToastStore } from "@halonicjs/studio-kit";
import { type ReactNode, useState } from "react";
import type { RoutinesHost, RoutineView } from "../api.ts";
import { RunDialog, runDialogReason } from "./run-dialog.tsx";
import { runRoutineNow } from "./run-now.ts";
import type { RunNowGate } from "./run-now-gate.ts";

/** What the routine page's **Run now** needs, wherever it is drawn: the header or the phone's bar. */
export interface RunNow {
  /** Starts the run, or asks first in the run dialog when the routine isn't fully live. */
  readonly press: () => void;
  /**
   * While a press waits for the agent host or the host still answers a start; a second press then
   * starts nothing.
   */
  readonly starting: boolean;
  /** A press made while the agent host starts, for the page's waiting line (HAL-21951). */
  readonly early: EarlyPress;
  /** The run dialog while it asks, else `null`. */
  readonly dialog: ReactNode;
}

/**
 * **Run now** for the routine page (`routines.page.run-now`): a press starts the routine's target
 * and says what happened with a toast; on a routine that isn't fully live it asks first. Nothing
 * starts while the gate says the sandbox can't start, or while a start is still being answered. A
 * press while the agent host starts waits for the sandbox check, then starts by itself (HAL-21951).
 */
export function useRunNow(
  host: RoutinesHost,
  routine: RoutineView | undefined,
  gate: RunNowGate,
  openRun: ((runId: string) => void) | undefined,
  /** Reads the runs again once Run now is done, so the Runs view shows a new run at once (C587 #4). */
  onDone: () => void,
  announce: ((line: string) => void) | undefined,
): RunNow {
  const toasts = useToastStore();
  // A second press while the host still starts the first run would start a second run.
  const [starting, setStarting] = useState(false);
  const [asking, setAsking] = useState(false);
  const early = useEarlyPress(gate.sandbox, { cantRunId: gate.cantRunId, announce });
  const busy = starting || early.since !== undefined;
  const start = () => {
    if (routine === undefined || busy || gate.unavailable !== undefined) return;
    setAsking(false);
    early.press(() => {
      setStarting(true);
      void runRoutineNow(host, toasts, routine, openRun).finally(() => {
        setStarting(false);
        onDone();
      });
    });
  };
  const press = () => {
    if (routine === undefined || busy) return;
    if (runDialogReason(host, routine) === undefined) start();
    else setAsking(true);
  };
  const dialog =
    asking && routine !== undefined ? (
      <RunDialog host={host} routine={routine} onRun={start} onCancel={() => setAsking(false)} />
    ) : null;
  return { press, starting: busy, early, dialog };
}
