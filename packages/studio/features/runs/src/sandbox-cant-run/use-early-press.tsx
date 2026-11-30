import { useEffect, useRef, useState } from "react";
import { cantRunWords } from "./cant-run-words.ts";
import type { SandboxStart } from "./use-sandbox-start.ts";

/**
 * A run control's press made before the first sandbox check answered (HAL-21951).
 *
 * - `since`: when the waiting press was made; `undefined` while none waits.
 * - `press`: starts at once once the check has answered, or keeps `start` until it does. While a
 *   press waits, more presses do nothing; while the check refuses, a press starts nothing.
 * - `cancel`: drops the waiting press; nothing starts.
 */
export interface EarlyPress {
  readonly since: Date | undefined;
  readonly press: (start: () => void) => void;
  readonly cancel: () => void;
}

/** What {@link useEarlyPress} needs from the page besides the check. */
export interface EarlyPressOptions {
  /** The `id` of the can't-run Callout's first line, which takes focus when the check refuses. */
  readonly cantRunId: string;
  /** Reads a line to screen readers, politely; without it nothing is read. */
  readonly announce?: ((line: string) => void) | undefined;
}

/**
 * Keeps a run control on while the agent host starts (requirement `runs.sandbox-cant-run`): a press
 * before the first check answered waits, then starts by itself once the check passes, or once it
 * can't run, as a control that never waited would. A check that refuses starts nothing and moves
 * focus to the Callout, so a waiting press never runs without the sandbox. `start` is made at the
 * press, so the run takes the inputs as they were then. Leaving the page drops the press.
 *
 * @example
 * const early = useEarlyPress(sandbox, { cantRunId, announce });
 * <Button busy={early.since !== undefined} onClick={() => early.press(() => run(input))}>Run</Button>
 */
export function useEarlyPress(
  sandbox: Pick<SandboxStart, "starting" | "refused">,
  options: EarlyPressOptions,
): EarlyPress {
  const [since, setSince] = useState<Date>();
  // A ref, so the answer starts the press it found even when the page drew in between.
  const waiting = useRef<(() => void) | undefined>(undefined);
  const latest = useRef(options);
  latest.current = options;
  const { starting, refused } = sandbox;

  // `since` too: a press made from a render drawn before the check answered, such as Try it's
  // after the trust gate, waits although the check already has; its own render starts or drops it
  // (HAL-22024).
  useEffect(() => {
    const start = waiting.current;
    if (start === undefined || since === undefined || starting) return;
    waiting.current = undefined;
    setSince(undefined);
    if (refused !== undefined) {
      document.getElementById(latest.current.cantRunId)?.focus();
      return;
    }
    latest.current.announce?.(cantRunWords.runStarting);
    start();
  }, [starting, refused, since]);

  // Leaving the page drops the press: an answer after that starts nothing.
  useEffect(
    () => () => {
      waiting.current = undefined;
    },
    [],
  );

  const press = (start: () => void) => {
    if (waiting.current !== undefined || refused !== undefined) return;
    if (!starting) {
      start();
      return;
    }
    waiting.current = start;
    setSince(new Date());
  };
  const cancel = () => {
    waiting.current = undefined;
    setSince(undefined);
  };
  return { since, press, cancel };
}
