import { ListHeading } from "@halonicjs/studio-kit";
import { useId } from "react";
import { runLogWords } from "../run-log-words.ts";
import { everyStepWords } from "../run-words.ts";
import { BlockedSitesLogLines } from "./blocked-sites.tsx";
import type { RunLogLine } from "./run-log-model.ts";

/**
 * The run log view (checklist part 1, 1.10): under the "Every step" heading,
 * one numbered line per event, in monospace, as plain text. Long lines wrap
 * and are never cut sideways.
 */
export function RunLog({
  lines,
  docked = false,
}: {
  readonly lines: readonly RunLogLine[];
  /** In the card beside a run's canvas, under its own Every step: no box and no second heading. */
  readonly docked?: boolean;
}) {
  const headingId = useId();
  const list = (
    <ol
      aria-label={runLogWords.label}
      // Docked, the card's 16px on both sides, as Every step's rows have.
      className={`flex flex-col gap-1 ${docked ? "px-4" : "px-4 pt-1 pb-4"}`}
    >
      {lines.map((line) =>
        line.kind === "blocked" ? (
          <li key={`blocked-${line.seq}-${line.step.state}`} className="pl-[7ch]">
            <BlockedSitesLogLines step={line.step} />
          </li>
        ) : (
          <li key={line.seq} className="flex gap-2 font-mono text-small">
            <span className="w-[5ch] shrink-0 text-right text-fg-muted tabular-nums">
              {line.seq}
            </span>
            <span className="min-w-0 wrap-anywhere">
              <span className="text-fg-muted tabular-nums">{line.time}</span>{" "}
              <LineText line={line} />
            </span>
          </li>
        ),
      )}
    </ol>
  );
  if (docked) return list;
  return (
    <div className="rounded-md border border-border">
      <ListHeading id={headingId} name={everyStepWords.heading} />
      {list}
    </div>
  );
}

/** An event's type and fields, or a line in words such as an "Allow this address?" answer. */
function LineText({ line }: { readonly line: Exclude<RunLogLine, { kind: "blocked" }> }) {
  if (line.kind === "words") {
    return <span className="text-fg">{line.text}</span>;
  }
  return (
    <>
      <span className="text-fg">{line.type}</span>{" "}
      <span className="text-fg-muted">{line.fields}</span>
    </>
  );
}
