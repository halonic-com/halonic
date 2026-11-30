import type { TeamRunCommandPart, TeamRunStep } from "@halonicjs/ports";
import {
  Button,
  ChevronRightIcon,
  decidedAt,
  enter,
  FileIcon,
  SearchIcon,
  SparkIcon,
  StatusChip,
} from "@halonicjs/studio-kit";
import {
  Fragment,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { activityWords } from "../activity-words.ts";
import { ActivitySkeleton, Section } from "./activity-parts.tsx";
import { reportMotion } from "./load-states.tsx";
import { useFollowSteps } from "./use-follow-steps.tsx";
import type { StepsRead } from "./use-run-steps.tsx";

/*
 * Commands and thinking in the activity panel (`messenger.activity-steps`, HAL-18568 revision 1):
 * the newest 3 steps under **Task**, and the run's whole list behind them. Read-only, and never a
 * command's output: the source drops it before a step is made. Thinking is plain text, never
 * Markdown, links or HTML (Julian's condition on HAL-18567). Only the board sees this panel, on
 * its own machine: if it is ever shown to anyone else, commands and thinking go off by default
 * first (Julian's condition, `messenger.activity-steps`).
 */

const words = activityWords.steps;

/** How many of the newest steps the panel shows while the run goes. */
const previewSteps = 3;

/**
 * A way into the list: "All 11 steps ›", or on the last run "Commands and thinking · 11 steps ›".
 */
export function OpenSteps({
  label,
  onOpen,
}: {
  readonly label: string;
  readonly onOpen: () => void;
}) {
  return (
    <button
      type="button"
      data-open-steps=""
      onClick={onOpen}
      className="focus-ring self-start rounded-sm text-small text-accent-text hover:underline"
    >
      {label}
      <span aria-hidden="true"> ›</span>
    </button>
  );
}

/**
 * The section under **Task** while the run goes: its newest 3 steps, then "All 11 steps ›" from the
 * first step on, since the preview cuts a long command at 2 lines (Noah's design check, HAL-21855).
 */
export function StepsPreview({
  read,
  showingLast,
  onOpen,
}: {
  readonly read: StepsRead;
  /** The Messenger's one "Showing what it said last." line (Nina's words check). */
  readonly showingLast: string;
  readonly onOpen: () => void;
}) {
  const total = read.steps?.total ?? 0;
  return (
    <Section title={words.title}>
      <StepsState read={read} showingLast={showingLast}>
        {(steps) => (
          <>
            <StepList
              steps={steps.slice(-previewSteps)}
              first={total - Math.min(previewSteps, steps.length)}
              compact
            />
            {total > 0 ? <OpenSteps label={words.all(total)} onOpen={onOpen} /> : null}
          </>
        )}
      </StepsState>
    </Section>
  );
}

/**
 * The run's whole list, inside the panel: the run in the top line, and every step oldest first.
 * "No thinking shared in this run." when no step is thinking, which is the usual case. Its way
 * back, **‹ Activity**, leads the panel's header (`BackToActivity`).
 */
export function StepsList({
  read,
  showingLast,
  run,
  facts,
}: {
  readonly read: StepsRead;
  readonly showingLast: string;
  /** The run's short ID, "3f9c2a", for the list's label. */
  readonly run: string;
  /** The top line: "HAL-18602 · run 3f9c2a", or "Done · 14:02–14:09 · 7 min" once it ended. */
  readonly facts: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-fg-muted">{facts}</p>
      <StepsState read={read} showingLast={showingLast}>
        {(steps) => (
          <>
            {steps.some((step) => step.kind === "thinking") ? null : (
              <p className="text-small text-fg-muted">{words.noThinking}</p>
            )}
            <FollowedList steps={steps} total={read.steps?.total ?? steps.length} run={run} />
          </>
        )}
      </StepsState>
    </div>
  );
}

/**
 * "‹ Activity": from the list back to the panel, in the header's leading slot, where **‹ Channel**
 * or a narrow window's **‹ Chief** goes, one back link per level (Noah's design check, HAL-21855).
 * It takes the focus as the list opens.
 */
export function BackToActivity({ onBack }: { readonly onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  return (
    <button
      ref={back}
      type="button"
      data-back-to-activity=""
      aria-label={words.backName}
      onClick={onBack}
      className="focus-ring inline-flex min-h-6 items-center gap-1 rounded-sm text-small text-fg-muted hover:text-fg"
    >
      <span aria-hidden="true">‹</span>
      {words.back}
    </button>
  );
}

/**
 * The steps, or what stands in for them: the skeleton while the first read comes, "Couldn't read
 * the commands." with **Try again**, the line for an agent that doesn't run on ACPX, or "No steps
 * yet.". A later failed read keeps the steps, with "Showing what it said last.".
 */
function StepsState({
  read,
  showingLast,
  children,
}: {
  readonly read: StepsRead;
  readonly showingLast: string;
  readonly children: (steps: readonly TeamRunStep[]) => ReactNode;
}) {
  const { steps, failure, readNow } = read;
  if (steps === undefined && failure !== undefined) return <CantReadSteps readNow={readNow} />;
  if (steps === undefined) return <ActivitySkeleton />;
  if (!steps.readable) return <p className="text-small text-fg-muted">{words.otherAgent}</p>;
  if (steps.steps.length === 0) return <p className="text-small text-fg-muted">{words.noSteps}</p>;
  return (
    <>
      {failure === undefined ? null : <p className="text-small text-fg-muted">{showingLast}</p>}
      {children(steps.steps)}
    </>
  );
}

/**
 * "Couldn't read the commands." and a small **Try again**, flush with the section's other lines
 * (Noah's design check, HAL-21855). Also under an ended run's **Last run** card, which is read
 * only once, so without it a failed read would stay blank until the panel opens again.
 */
export function CantReadSteps({ readNow }: { readonly readNow: () => void }) {
  return (
    <div className="flex flex-col items-start gap-1 text-small">
      <p className="text-fg-muted">{words.cantRead}</p>
      <button
        type="button"
        onClick={readNow}
        className="focus-ring rounded-sm text-accent-text hover:underline"
      >
        {activityWords.tryAgain}
      </button>
    </div>
  );
}

/**
 * The list's steps, kept at the newest while steps come, with **Jump to newest ↓** once the person
 * scrolled up: the same pill as the chat's new messages, held at the bottom of the panel's body.
 */
function FollowedList({
  steps,
  total,
  run,
}: {
  readonly steps: readonly TeamRunStep[];
  readonly total: number;
  readonly run: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  const follow = useFollowSteps(list, total);
  return (
    <>
      <StepList
        steps={steps}
        first={total - steps.length}
        label={words.listLabel(run)}
        listRef={list}
      />
      {/* Always there and of no height, so the pill coming and going never moves the list. */}
      <div className="pointer-events-none sticky bottom-2 flex h-0 items-end justify-center">
        {follow.behind ? (
          <span ref={arrive} data-jump-to-newest="" className="pointer-events-auto">
            <Button size="sm" variant="secondary" onClick={follow.toNewest}>
              {words.jumpToNewest}
              <span aria-hidden="true"> ↓</span>
            </Button>
          </span>
        ) : null}
      </div>
    </>
  );
}

/** Rises into view once, as it mounts, as the chat's new-messages pill does. */
function arrive(element: HTMLElement | null): void {
  if (element !== null) enter(element).catch(reportMotion);
}

/**
 * An ordered list of steps. New steps are not announced: they come every few seconds and would
 * drown out everything else (section 3).
 */
function StepList({
  steps,
  first,
  label,
  compact = false,
  listRef,
}: {
  readonly steps: readonly TeamRunStep[];
  /**
   * The first step's place in the run. A row is keyed by its place, since steps from one piece of
   * the log share their time (HAL-18567 review).
   */
  readonly first: number;
  readonly label?: string;
  readonly compact?: boolean;
  readonly listRef?: RefObject<HTMLOListElement | null>;
}) {
  return (
    <ol ref={listRef} aria-label={label} className="flex flex-col gap-3">
      {steps.map((step, index) => (
        <StepRow key={first + index} step={step} compact={compact} />
      ))}
    </ol>
  );
}

function StepRow({ step, compact }: { readonly step: TeamRunStep; readonly compact: boolean }) {
  return (
    <li className="flex flex-col gap-1 text-small">
      <p className="flex items-center gap-2 text-fg-muted">
        <span aria-hidden="true" className="inline-grid size-icon-sm shrink-0 *:size-full">
          {iconOf(step)}
        </span>
        <time dateTime={step.at}>{decidedAt(new Date(step.at))}</time>
        {step.kind !== "thinking" && step.state === "failed" ? (
          <StatusChip tone="attention">{words.failed}</StatusChip>
        ) : null}
      </p>
      <StepBody step={step} compact={compact} />
      {step.kind !== "thinking" && step.state === "running" ? (
        <p className="flex items-center gap-2 text-fg-muted">
          <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
          {words.running}
        </p>
      ) : null}
    </li>
  );
}

function iconOf(step: TeamRunStep): ReactNode {
  if (step.kind === "thinking") return <SparkIcon />;
  if (step.kind === "tool") return step.label === "searched-files" ? <SearchIcon /> : <FileIcon />;
  return <ChevronRightIcon />;
}

function StepBody({ step, compact }: { readonly step: TeamRunStep; readonly compact: boolean }) {
  if (step.kind === "hidden-command") return <p className="text-fg-muted">{words.ranACommand}</p>;
  if (step.kind === "tool") {
    return <p className="text-fg-muted">{words.tool[step.label](step.count)}</p>;
  }
  if (step.kind === "thinking") return <Thinking text={step.text} compact={compact} />;
  return (
    <>
      {step.reason === undefined ? null : (
        <p className="break-words text-body">
          <bdi>
            <Parts parts={step.reason} />
          </bdi>
        </p>
      )}
      <code
        className={`self-start max-w-full whitespace-pre-wrap break-words rounded-md border border-border bg-surface-subtle px-2 py-1 font-mono text-small ${compact ? "line-clamp-2" : ""}`}
      >
        <bdi>
          <Parts parts={step.command} />
        </bdi>
      </code>
    </>
  );
}

/**
 * "Thinking", then the paragraph in the muted colour with a rule on its left: 2 lines in the
 * panel, 3 in the list, and **Show all** opens it at once, with no height motion.
 */
function Thinking({
  text,
  compact,
}: {
  readonly text: readonly TeamRunCommandPart[];
  readonly compact: boolean;
}) {
  const [all, setAll] = useState(false);
  const paragraph = useRef<HTMLParagraphElement>(null);
  const cut = useIsCut(paragraph, text, compact);
  const clamp = compact ? "line-clamp-2" : "line-clamp-3";
  return (
    <div className="flex flex-col gap-1">
      <p className="text-fg-muted">{words.thinking}</p>
      <p
        ref={paragraph}
        className={`whitespace-pre-wrap break-words border-s-2 border-border ps-2 text-fg-muted ${all ? "" : clamp}`}
      >
        <bdi>
          <Parts parts={text} />
        </bdi>
      </p>
      {cut || all ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="focus-ring self-start rounded-sm text-small text-accent-text hover:underline"
        >
          {words.showAll}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Whether the clamped thought hides lines: **Show all** shows only then, since on a thought that
 * fits it would do nothing (Noah's design check, HAL-21855). Measured again when the text changes
 * and when the paragraph's width does, as a sheet or a narrow window rewraps it.
 */
function useIsCut(
  paragraph: RefObject<HTMLParagraphElement | null>,
  text: readonly TeamRunCommandPart[],
  compact: boolean,
): boolean {
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const element = paragraph.current;
    if (element === null) return;
    const measure = () => setCut(element.scrollHeight > element.clientHeight);
    measure();
    // jsdom has no ResizeObserver; the measure above still runs there.
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [paragraph, text, compact]);
  return cut;
}

/**
 * Text as React text, so nothing in it is read as markup; a hidden value is a muted •••. The caller
 * wraps the whole text in one `<bdi>`, so a command reads as one block in right-to-left text
 * (HAL-18567 review). A screen reader hears "Hidden" in place of the dots, which can't take focus
 * to show their tooltip (Noah's design check, HAL-21855).
 */
function Parts({ parts }: { readonly parts: readonly TeamRunCommandPart[] }) {
  return parts.map((part, index) =>
    part.text === undefined ? (
      <span key={index} title={words.hidden} className="text-fg-muted">
        <span aria-hidden="true">•••</span>
        <span className="sr-only"> {words.hidden} </span>
      </span>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}
