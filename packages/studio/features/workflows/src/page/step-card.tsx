import { StatusChip } from "@halonicjs/studio-kit";
import { type ChangeMarkKind, itemReviewWords } from "@halonicjs/studio-shell";
import { useEffect, useId, useRef } from "react";
import type { WorkflowStep } from "../api.ts";
import type { Box } from "../canvas/geometry.ts";
import { configurationWords } from "../configuration/configuration-words.ts";
import type { ProblemMark } from "../configuration/problem-lines.ts";
import { useStepChange } from "../review/workflow-review.tsx";
import type { StepMark } from "../start/run-strip.ts";
import { startWords } from "../start/start-words.ts";
import type { ConnectTarget } from "./connect-port.tsx";
import { pageWords } from "./page-words.ts";
import { type CanvasLook, StatusDot } from "./status-dot.tsx";

/** Props for {@link StepCard}. */
export interface StepCardProps {
  readonly step: WorkflowStep;
  readonly box: Box;
  /** The first step carries the "Start" chip. */
  readonly first: boolean;
  readonly selected: boolean;
  /** One of the steps the page was opened to outline, such as those that run an agent (flow-workflows 9). */
  readonly outlined?: boolean;
  /** The step the shown run failed in: ringed in danger with its **Failed** chip (D8). */
  readonly failed?: boolean;
  /** How the step stands in the shown run: draws its status dot; absent when it was not reached. */
  readonly mark?: StepMark | undefined;
  /** How the card is drawn: the editor's canvas, or Runs' read-only one (`workflows.canvas.run-look`). */
  readonly look?: CanvasLook | undefined;
  /** The step the shown run is in: on Runs' canvas its border takes its mark's colour. */
  readonly current?: boolean | undefined;
  /** The shown run did not reach the step: on Runs' canvas its title is subtle. */
  readonly unreached?: boolean | undefined;
  /** What the checks found in the step: its border and problem line (flow-workflows 4.4). */
  readonly problems?: ProblemMark | undefined;
  /** Take focus on mount, for the card a problem's link opened. */
  readonly focusOnMount?: boolean;
  /** Where the step leads, for a screen reader that can't see the arrows; absent for an end step. */
  readonly waysOn?: string | undefined;
  readonly onSelect: () => void;
  /** Told when the card takes focus, so the canvas can bring it into view. */
  readonly onFocus?: ((event: React.FocusEvent<HTMLButtonElement>) => void) | undefined;
  /** During a drag from another step's port: a drop can land here, or will. */
  readonly connectTarget?: ConnectTarget | undefined;
}

/**
 * One step on the canvas (`workflows.page.step-cards`): its kind, its title (its id when it has none), and the agent it runs,
 * or "No agent" for a task step that has none (a run fails at a step without an agent). A
 * click selects it; the docked card that edits it lands with Configuration.
 *
 * A screen reader hears its title first, then its kind, the Start chip, its agent and how it stood
 * in the shown run and its problem line; then, as its description, the assistant's change to
 * review, its problems' full messages and where it leads (`waysOn`). The card looks the same: only the order it
 * is read in changes (a11y check E1, E3).
 */
export function StepCard({
  step,
  box,
  first,
  selected,
  outlined,
  failed,
  mark,
  look = "editor",
  current,
  unreached,
  problems,
  focusOnMount,
  waysOn,
  onSelect,
  onFocus,
  connectTarget,
}: StepCardProps) {
  const button = useRef<HTMLButtonElement>(null);
  const change = useStepChange(step.id);
  const { part, nameParts, descriptionParts } = cardParts(useId(), {
    step,
    first,
    mark,
    problems,
    waysOn,
    change,
  });
  useEffect(() => {
    if (focusOnMount) button.current?.focus();
  }, [focusOnMount]);
  const ring = ringOf(failed === true, selected, problems?.severity, outlined === true);
  const run = runLookOf({ look, current, failed: failed === true, mark, selected, unreached });
  const edge = run.edge ?? ring;
  const outline = outlineOf(connectTarget);
  // The assistant's change to the step: an edge in its colour, as the mark above the canvas has,
  // and the same in words in its description (a11y check RV3).
  const changed = changeEdges[change ?? "none"];
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-pressed={selected}
        data-step={step.id}
        data-connect-target={connectTarget}
        aria-labelledby={nameParts.join(" ")}
        aria-describedby={descriptionParts.length === 0 ? undefined : descriptionParts.join(" ")}
        onClick={onSelect}
        onFocus={onFocus}
        // Dragging the background pans; a press on a card must not start that.
        onPointerDown={(event) => event.stopPropagation()}
        style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
        // Keyboard focus wears Studio's ring with its gap, outside the selection's border (C332 SC1).
        className={`focus-ring absolute flex flex-col items-start justify-center gap-0.5 rounded-lg border bg-surface px-3 text-left ${edge} ${outline} ${changed}`}
      >
        <span id={part.kind} className="text-caption text-fg-muted">
          {pageWords.stepKind[step.type]}
        </span>
        {first && (
          <span
            id={part.start}
            className="absolute bottom-full left-3 rounded-full border border-border bg-surface px-2 text-caption text-accent-text"
          >
            {pageWords.startChip}
          </span>
        )}
        <span
          id={part.title}
          title={step.title ?? step.id}
          className={`${step.type === "task" ? "truncate" : "line-clamp-2"} w-full min-w-0 break-words text-small font-medium ${run.title}`}
        >
          {step.title ?? step.id}
        </span>
        {mark !== undefined && (
          <span id={part.mark} className="contents">
            <StatusDot mark={mark} look={look} style={dotPlace(box, look)} />
          </span>
        )}
        {failed && (
          // On the top edge at the right, as Start sits at the left, so the name keeps its line. The
          // dot's word already says "Failed" to a screen reader, so the chip is left out of the
          // card's name and said once (HAL-13100). Its fill is see-through, so it sits on the
          // card's surface over the canvas. Both chips stand on the edge, their bottoms on it whatever
          // their height, so they line up when the first step fails and stay clear of the kind label
          // (HAL-14627).
          <span
            aria-hidden="true"
            className="absolute right-3 bottom-full flex rounded-xs bg-surface"
          >
            <StatusChip tone="danger">{startWords.failedChip}</StatusChip>
          </span>
        )}
        {step.type === "task" && (
          <span id={part.agent} className="text-small text-fg-muted">
            {step.agent ?? pageWords.noAgent}
          </span>
        )}
        {problems !== undefined && <ProblemLine id={part.problems} problems={problems} />}
      </button>
      {/* Hidden, outside the button so they aren't part of the card's text; a description still reads them. */}
      {problems !== undefined && (
        <span id={part.detail} hidden>
          {problems.detail}
        </span>
      )}
      {waysOn !== undefined && (
        <span id={part.waysOn} hidden>
          {waysOn}
        </span>
      )}
      {change !== undefined && (
        <span id={part.change} hidden>
          {itemReviewWords.stepToReview[change]}
        </span>
      )}
    </>
  );
}

/** The canvas's card for `stepId` inside `within`, so the page can hand it focus back. */
export function stepCardIn(
  within: HTMLElement | null,
  stepId: string,
): HTMLButtonElement | undefined {
  const cards = within?.querySelectorAll<HTMLButtonElement>("button[data-step]") ?? [];
  return [...cards].find((card) => card.getAttribute("data-step") === stepId);
}

/**
 * The ids of the card's parts, unique to this card on the page, and which of them it is named and
 * described by: its name is read from the title, kind, Start chip, agent, run mark and problem
 * line; its description from the assistant's change to review, its problems' full messages, then
 * where it leads.
 */
function cardParts(
  id: string,
  {
    step,
    first,
    mark,
    problems,
    waysOn,
    change,
  }: Pick<StepCardProps, "step" | "first" | "mark" | "problems" | "waysOn"> & {
    readonly change: ChangeMarkKind | undefined;
  },
) {
  const part = {
    title: `${id}-title`,
    kind: `${id}-kind`,
    start: `${id}-start`,
    agent: `${id}-agent`,
    mark: `${id}-mark`,
    problems: `${id}-problems`,
    detail: `${id}-detail`,
    waysOn: `${id}-ways-on`,
    change: `${id}-change`,
  };
  const present = (partId: string | false): partId is string => partId !== false;
  const nameParts = [
    part.title,
    part.kind,
    first && part.start,
    step.type === "task" && part.agent,
    mark !== undefined && part.mark,
    problems !== undefined && part.problems,
  ].filter(present);
  const descriptionParts = [
    change !== undefined && part.change,
    problems !== undefined && part.detail,
    waysOn !== undefined && part.waysOn,
  ].filter(present);
  return { part, nameParts, descriptionParts };
}

/** How far the Start chip rises above its card's top edge, in px: its 16 px height, as it stands on it. */
const START_CHIP_RISE = 16;

/**
 * How far the problem line hangs below its card's bottom edge, in px: the status chip's 20 px
 * least height (`min-h-5`).
 */
const PROBLEM_LINE_DROP = 20;

/** What hangs off a card's edges besides the card itself. */
export interface CardParts {
  /** The first step's Start chip, which stands on its top edge. */
  readonly start: boolean;
  /** A step with a problem's line, which hangs from its bottom edge. */
  readonly problem: boolean;
}

/**
 * All that a card draws, its Start chip and its problem line included, in the canvas surface's
 * coordinates: what panning a card into view has to show (`workflows.canvas.focus-in-view`).
 */
export function cardExtent(box: Box, parts: CardParts): Box {
  const rise = parts.start ? START_CHIP_RISE : 0;
  const drop = parts.problem ? PROBLEM_LINE_DROP : 0;
  return { ...box, y: box.y - rise, height: box.height + rise + drop };
}

/**
 * The status dot's size and its centre's distance in from the card's top-right corner, in px. On
 * Runs' canvas the dot is 18 px and centred on the corner, so it stands 9 px out of the card.
 */
export const DOT = 10;
export const RUN_DOT = 18;
const DOT_SIZE: Record<CanvasLook, number> = { editor: DOT, run: RUN_DOT };
const DOT_INSET: Record<CanvasLook, number> = { editor: 14, run: 0 };
/** The card's border width: an absolute child is placed from inside it, `dotCentre` from the outer edge. */
export const CARD_BORDER = 1;

/** The border of the step the run is in on Runs' canvas, in its mark's colour. */
const CURRENT_BORDER: Record<StepMark, string> = {
  done: "border-success",
  running: "border-accent",
  waiting: "border-warning",
  failed: "border-danger",
  stopped: "border-fg-muted",
};

/**
 * What Runs' canvas changes on a card (`workflows.canvas.run-look`): the step the run is in wears
 * its mark's colour, whatever the mark (HAL-22136), and keeps the selection's ring outside that
 * border while picked; a failed one keeps its danger ring. A step the run did not reach has a
 * subtle title. `edge` is absent where the card keeps its usual border.
 */
function runLookOf(
  card: Pick<StepCardProps, "look" | "current" | "failed" | "mark" | "selected" | "unreached">,
): { readonly edge: string | undefined; readonly title: string } {
  if (card.look !== "run") return { edge: undefined, title: "text-fg" };
  const title = card.unreached === true ? "text-fg-subtle" : "text-fg";
  if (card.current !== true || card.failed === true || card.mark === undefined) {
    return { edge: undefined, title };
  }
  const border = CURRENT_BORDER[card.mark];
  return { edge: card.selected ? `${border} ring-2 ring-accent` : border, title };
}

/** Where the status dot sits on its card, from inside the card's border. */
function dotPlace(box: Box, look: CanvasLook): React.CSSProperties {
  const size = DOT_SIZE[look];
  return {
    left: box.width - DOT_INSET[look] - size / 2 - CARD_BORDER,
    top: DOT_INSET[look] - size / 2 - CARD_BORDER,
    width: size,
    height: size,
  };
}

/** The colour the point of light takes on a step's dot: the dot's own. */
export const DOT_VAR: Record<StepMark, string> = {
  done: "var(--color-success)",
  running: "var(--color-accent)",
  waiting: "var(--color-warning)",
  failed: "var(--color-danger)",
  stopped: "var(--color-fg-muted)",
};

/** Where a step's status dot is centred, in the canvas surface's coordinates. */
export function dotCentre(box: Box, look: CanvasLook = "editor") {
  return { x: box.x + box.width - DOT_INSET[look], y: box.y + DOT_INSET[look] };
}

/** A step a drop can land on has a light outline; the one under the pointer a stronger one. */
const CONNECT_OUTLINE: Record<ConnectTarget, string> = {
  can: "outline-1 outline-offset-4 outline-accent outline-dashed",
  over: "outline-2 outline-offset-4 outline-accent",
};

function outlineOf(connectTarget: ConnectTarget | undefined): string {
  return connectTarget === undefined ? "" : CONNECT_OUTLINE[connectTarget];
}

/**
 * The problem line (flow-workflows 4.4): "✕ Uses a missing agent" in the colour of the worst
 * problem, with each problem's full message as its tooltip for the mouse; keyboard and screen
 * reader users get the same messages as the card's description, and on its docked card. The card has no room for a fourth line,
 * so the line hangs from its bottom edge at the left, as the Failed chip stands on its top edge at
 * the right. It is at most 80px wide, so it ends before the middle of the edge where the arrows
 * leave; its words are cut short there, never its glyph (Noah, HAL-15171). A screen reader hears
 * the whole line in the card's name, after "Error" or "Warning".
 */
function ProblemLine({ id, problems }: { readonly id: string; readonly problems: ProblemMark }) {
  return (
    <span
      id={id}
      title={problems.detail}
      className="absolute top-full left-3 flex max-w-20 rounded-xs bg-surface"
    >
      <StatusChip tone={problems.severity === "error" ? "danger" : "attention"}>
        <span aria-hidden="true" className="shrink-0">{`${problems.glyph} `}</span>
        <span className="sr-only">{configurationWords[problems.severity]}: </span>
        <span className="min-w-0 truncate">{problems.line}</span>
      </StatusChip>
    </span>
  );
}

/**
 * The edge on the card's start side for the assistant's change, by kind, as `ChangeMark` draws it:
 * 2px, so a change looks the same wherever it's marked (AI changes 1.2). A wider edge would wedge
 * at the card's rounded corners and, in accent, read as half the selection's ring.
 */
const changeEdges = {
  added: "border-s-2 border-s-success",
  removed: "border-s-2 border-s-danger",
  changed: "border-s-2 border-s-accent",
  none: "",
} as const;

/**
 * A failed step shows the danger ring over the selection's: the run's outcome is the news (D8). A
 * step with a problem has a border in its colour, which the selection's ring covers while it's picked.
 * An outlined step that isn't picked and has no problem has a dashed accent border, so it doesn't
 * read as the selection.
 */
function ringOf(
  failed: boolean,
  selected: boolean,
  problem: ProblemMark["severity"] | undefined,
  outlined: boolean,
): string {
  if (failed) return "border-danger ring-2 ring-danger";
  if (selected) return "border-accent ring-2 ring-accent";
  if (problem === "error") return "border-danger";
  if (problem === "warning") return "border-attention";
  return outlined ? "border-2 border-dashed border-accent" : "border-border";
}
