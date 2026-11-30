import { useWaitedMs, WaitingLine, type WaitingLinePlacement } from "@halonicjs/studio-kit";
import { cantRunWords } from "./cant-run-words.ts";
import type { EarlyPress } from "./use-early-press.tsx";

/** Props for {@link EarlyPressLine}. */
export interface EarlyPressLineProps {
  /** The page's {@link EarlyPress}; the line shows while a press waits. */
  readonly press: EarlyPress;
  /**
   * Whether the line offers **Cancel**. A card whose own Cancel closes it, and so drops the press,
   * leaves it out, so there are never two Cancels side by side.
   */
  readonly cancellable?: boolean;
  readonly placement?: WaitingLinePlacement;
}

/**
 * The line while a run control's press waits for the agent host (requirement
 * `runs.sandbox-cant-run`): from 2 seconds, "Getting runs ready…" with the time waited and
 * **Cancel**; before that the control's own busy state covers the wait.
 *
 * @example
 * <EarlyPressLine press={early} placement="banner" />
 */
export function EarlyPressLine({
  press,
  cancellable = true,
  placement = "inline",
}: EarlyPressLineProps) {
  if (press.since === undefined) return null;
  return (
    <Waiting
      since={press.since}
      cancel={cancellable ? press.cancel : undefined}
      placement={placement}
    />
  );
}

/** The WaitingLine itself, apart so only it draws again each second. */
function Waiting({
  since,
  cancel,
  placement,
}: {
  readonly since: Date;
  readonly cancel: (() => void) | undefined;
  readonly placement: WaitingLinePlacement;
}) {
  const waitedMs = useWaitedMs(since);
  return (
    <WaitingLine
      what={cantRunWords.gettingRunsReady}
      waitedMs={waitedMs}
      actions={cancel === undefined ? [] : [{ label: cantRunWords.cancelPress, onClick: cancel }]}
      placement={placement}
    />
  );
}
