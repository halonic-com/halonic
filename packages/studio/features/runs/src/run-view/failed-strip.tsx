import {
  Button,
  type CalloutAction,
  Tooltip,
  type TooltipTriggerProps,
} from "@halonicjs/studio-kit";
import { type ReactNode, useId, useState } from "react";
import { CrossGlyph } from "./every-step.tsx";

/**
 * A failed run's banner on the canvas, as a strip across the pane like a waiting run's
 * (`runs.run-canvas-looks`, HAL-22134): at least 48px, a hairline under it, the danger tone's soft
 * fill, the 20px round × of a failed step in `danger`, the banner's words, and its buttons at the
 * right, the first filled as the waiting strip's, each heard with the words (C461 BN1).
 */
export function FailedStrip({
  name,
  title,
  lines,
  actions,
}: {
  /** The region's name, the banner's hidden title. */
  readonly name: string;
  readonly title: ReactNode;
  readonly lines: readonly string[];
  readonly actions: readonly CalloutAction[];
}) {
  const wordsId = useId();
  return (
    <section
      aria-label={name}
      className="flex min-h-12 shrink-0 items-center gap-3 border-b border-border bg-danger-soft px-4 py-2"
    >
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-danger text-on-danger forced-colors:border forced-colors:border-[CanvasText]">
        <CrossGlyph size="size-3" />
      </span>
      <div id={wordsId} className="min-w-0 flex-1 text-body">
        {title === undefined ? null : <p className="text-body-strong">{title}</p>}
        {lines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </div>
      {actions.length === 0 ? null : (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {actions.map((action, index) => (
            <StripButton
              key={action.label}
              action={action}
              primary={index === 0}
              describedBy={wordsId}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * One of the strip's buttons, busy while the promise its action returns runs, as a Callout's is,
 * with ↗ and its tooltip for one that leaves Studio.
 */
function StripButton({
  action,
  primary,
  describedBy,
}: {
  readonly action: CalloutAction;
  readonly primary: boolean;
  readonly describedBy: string;
}) {
  const [busy, setBusy] = useState(false);
  const description = [action.describedBy, describedBy].filter((id) => id !== undefined).join(" ");
  function run() {
    const result = action.onClick();
    if (result === undefined) return;
    setBusy(true);
    // A rejection is the screen's to report; `finally` passes it on rather than hide it.
    return result.finally(() => setBusy(false));
  }
  const button = (trigger: TooltipTriggerProps) => (
    <Button
      variant={primary ? "primary" : "secondary"}
      busy={busy}
      busyLabel={action.busyLabel}
      onClick={() => void run()}
      aria-describedby={description}
      {...trigger}
    >
      {action.label}
      {action.opens === undefined ? null : (
        <>
          <span aria-hidden="true"> ↗</span>
          <span className="sr-only">. {action.opens}</span>
        </>
      )}
    </Button>
  );
  if (action.opens === undefined) return button({});
  return (
    <Tooltip text={action.opens} isName>
      {button}
    </Tooltip>
  );
}
