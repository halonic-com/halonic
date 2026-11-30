import { Button, MaximiseIcon, PlusIcon } from "@halonicjs/studio-kit";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { WorkflowProblem, WorkflowView } from "../api.ts";
import { boxesFor } from "../canvas/auto-layout.ts";
import {
  type Box,
  boundsOf,
  fitView,
  panBy,
  panToShow,
  toCanvas,
  type View,
  zoomAround,
} from "../canvas/geometry.ts";
import { cardProblems } from "../configuration/problem-lines.ts";
import type { StepMark } from "../start/run-strip.ts";
import { Arrows } from "./arrows.tsx";
import { CanvasToolbar, newStepPlace, TOOLBAR_GUTTER } from "./canvas-toolbar.tsx";
import { ConnectLine, ConnectPort, useConnectDrag } from "./connect-port.tsx";
import { stepNamesOf } from "./page-view.ts";
import { pageWords } from "./page-words.ts";
import { PointOfLight } from "./point-of-light.tsx";
import type { CanvasLook } from "./status-dot.tsx";
import { cardExtent, DOT_VAR, dotCentre, StepCard } from "./step-card.tsx";
import { waysOnFrom } from "./ways-on.ts";
import { MinusIcon } from "./zoom-icons.tsx";

/**
 * The room the zoom buttons take at the left edge of the canvas, in pixels: their width and the
 * margin round them. A fit leaves it free, so no card sits under them.
 */
const ZOOM_GUTTER = 56;

/** The light's glow on Runs' canvas, in px: wide enough to show round its 18 px dot. */
const RUN_LIGHT_GLOW = 48;

/** What a viewport is taken to measure where the browser can't say (a test, a hidden tab). */
const FALLBACK_VIEWPORT = { width: 800, height: 600 };

/**
 * The workflow's canvas (`workflows.canvas`): step cards and arrows on a surface that pans by
 * dragging the background and zooms with the wheel or the buttons. It fits all steps once, when it
 * opens; after that the workflow can change under it and the zoom and pan stay (D9). The page
 * keeps the view (`saved`, `onView`), so it also stays across a visit to Configuration, and when a problem's link opens a card (kept
 * on purpose, D9). To open a
 * different workflow, give it a new `key`.
 */
export function WorkflowCanvas({
  workflow,
  selectedStep,
  problems = [],
  failedStep,
  route,
  marks,
  active,
  saved,
  onView,
  onSelectStep,
  edit,
  picked,
  outlined,
  docked = false,
  onBackgroundClick,
  focus,
  look = "editor",
}: {
  readonly workflow: WorkflowView;
  /** The zoom and pan the canvas had when it was last shown; absent the first time. */
  readonly saved?: View | undefined;
  /** Told each time the zoom or pan changes, so the page can hand it back on the next mount. */
  readonly onView?: ((view: View) => void) | undefined;
  /** The card that starts picked, when the person came from a problem's link. */
  readonly selectedStep?: string | undefined;
  /** What the checks found in the workflow: each card shows its own step's (flow-workflows 4.4). */
  readonly problems?: readonly WorkflowProblem[] | undefined;
  /** The step the shown run failed in, ringed with its Failed chip. */
  readonly failedStep?: string | undefined;
  /** The steps the shown run went through, in order; the arrows it went along are drawn blue. */
  readonly route?: readonly string[] | undefined;
  /** How each step the shown run reached stands: its status dot. */
  readonly marks?: Readonly<Record<string, StepMark>> | undefined;
  /** The step the shown run is in now: the point of light rests on its dot. */
  readonly active?: string | undefined;
  /** Told when a card is picked, so the page can dock what it has to say about the step. */
  readonly onSelectStep?: ((stepId: string) => void) | undefined;
  /** How the toolbar changes the workflow; absent where it can't, so the canvas has no toolbar. */
  readonly edit?: CanvasEdit | undefined;
  /**
   * The step the page has picked. When it changes (the step's card closed), the selection follows;
   * absent, the canvas keeps its own.
   */
  readonly picked?: string | undefined;
  /** The steps the page was opened to outline, with no card open (flow-workflows 9); absent is none. */
  readonly outlined?: readonly string[] | undefined;
  /** A card is docked at the right: a step picked while it is pans clear of it. */
  readonly docked?: boolean | undefined;
  /** A click on the background, not a drag: the page closes the picked step's card. */
  readonly onBackgroundClick?: (() => void) | undefined;
  /** Where focus goes once the page asks: a step's card, or the canvas itself. */
  readonly focus?: CanvasFocus | undefined;
  /** How it is drawn: the editor's canvas, or Runs' read-only one (`workflows.canvas.run-look`). */
  readonly look?: CanvasLook | undefined;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const [view, setView] = useState<View>(saved ?? { zoom: 1, pan: { x: 0, y: 0 } });
  useEffect(() => onView?.(view), [view, onView]);
  // A page that only picks (`picked`, as Runs does) starts on its pick, but its card never takes
  // focus: `selectedStep` alone does that, for a card a problem's link opened.
  const [selected, setSelected] = useState<string | undefined>(selectedStep ?? picked);
  // Only a change of the page's pick moves the selection, so a card a problem's link selected stays.
  const lastPicked = useRef(picked);
  useEffect(() => {
    if (picked === lastPicked.current) return;
    lastPicked.current = picked;
    setSelected(picked);
  }, [picked]);
  useEffect(() => {
    if (focus === undefined) return;
    const cards = viewport.current?.querySelectorAll<HTMLElement>("[data-step]") ?? [];
    const card = [...cards].find((one) => one.dataset["step"] === focus.step);
    (card ?? viewport.current)?.focus();
  }, [focus]);
  // Where a press on the background started, to tell a click from a pan.
  const pressedAt = useRef<{ x: number; y: number } | undefined>(undefined);

  const boxes = useMemo(
    () =>
      boxesFor(
        workflow.steps.map((step) => step.id),
        workflow.arrows,
        workflow.initial,
        workflow.layout,
      ),
    [workflow],
  );

  const stepName = useMemo(() => stepNamesOf(workflow.steps), [workflow]);

  const activeBox = active === undefined ? undefined : boxes.get(active);
  const activeMark = active === undefined ? undefined : marks?.[active];
  const activeDot =
    activeBox === undefined || activeMark === undefined
      ? undefined
      : { box: activeBox, mark: activeMark };

  const size = () => ({
    width: viewport.current?.clientWidth || FALLBACK_VIEWPORT.width,
    height: viewport.current?.clientHeight || FALLBACK_VIEWPORT.height,
  });
  // With a toolbar, a fit leaves its row at the top free too.
  const top = edit === undefined ? 0 : TOOLBAR_GUTTER;
  const fitAll = () => {
    const { width, height } = size();
    const room = { width: width - ZOOM_GUTTER, height: height - top };
    const fitted = fitView(boundsOf([...boxes.values()]), room);
    setView({ ...fitted, pan: { x: fitted.pan.x + ZOOM_GUTTER, y: fitted.pan.y + top } });
  };
  // Auto layout fits once the steps have their new places (flow-workflows 4.2).
  const fitOnMove = useRef(false);
  useLayoutEffect(() => {
    if (!fitOnMove.current) return;
    fitOnMove.current = false;
    fitAll();
  }, [boxes]);
  const addStep = async (type: "task" | "wait") => {
    // A new step follows the picked one, with an arrow from it; an End has no way on (C544-10).
    const from = workflow.steps.find((step) => step.id === selected && step.type !== "final")?.id;
    const after = from === undefined ? undefined : boxes.get(from);
    const id = await edit?.addStep(type, newStepPlace(boxes.values(), after), from);
    if (id === undefined) return;
    setSelected(id);
    onSelectStep?.(id);
  };
  const autoLayout = () => {
    // With no places saved there is nothing to move, so it only fits.
    if (Object.keys(workflow.layout).length === 0) return fitAll();
    fitOnMove.current = true;
    void edit?.autoLayout().then((moved) => {
      if (!moved) fitOnMove.current = false;
    });
  };
  // A drag from a step's port onto another adds an arrow (flow-workflows 4.3). The canvas point
  // under the pointer undoes the zoom and pan from the viewport's top left.
  const pointAt = (event: { readonly clientX: number; readonly clientY: number }) => {
    const rect = viewport.current?.getBoundingClientRect();
    return toCanvas(view, {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    });
  };
  const connect = edit?.connect;
  const connecting = useConnectDrag(
    boxes,
    pointAt,
    connect && ((from, to) => void connect(from, to)),
  );
  // Fit once, before the first paint, so the canvas never shows its steps in the wrong place. A
  // view the page kept stays as it was.
  useLayoutEffect(() => {
    if (saved === undefined) fitAll();
  }, []);

  const centre = () => ({ x: size().width / 2, y: size().height / 2 });
  // Where a card is shown when it's brought into view: clear of the zoom buttons, like a fit.
  const room = () => {
    const { width, height } = size();
    return { x: ZOOM_GUTTER, y: 0, width: width - ZOOM_GUTTER, height };
  };
  // A card reached with the keyboard pans into view, so focus never lands out of sight
  // (`workflows.canvas.focus-in-view`). A click doesn't pan: the card would move from under the
  // pointer before the click lands.
  const showFocused = (event: React.FocusEvent<HTMLButtonElement>, card: Box) => {
    if (!event.currentTarget.matches(":focus-visible")) return;
    setView((now) => panToShow(now, card, room()));
  };
  // The page docks a picked step's card at the right, which narrows the canvas. Once the card has
  // opened or been replaced, the click has landed, so the step pans just clear of it, at the same
  // zoom (`workflows.page.step-card`).
  useLayoutEffect(() => {
    if (picked === undefined || !docked) return;
    const box = boxes.get(picked);
    if (box === undefined) return;
    const parts = {
      start: picked === workflow.initial,
      problem: cardProblems(problems, picked) !== undefined,
    };
    setView((now) => panToShow(now, cardExtent(box, parts), room()));
  }, [picked, docked]);
  return (
    // A group, not an application: the canvas has no keys of its own, so a screen reader stays in
    // its reading mode here (a11y check E3).
    // biome-ignore lint/a11y/useSemanticElements: a canvas holds cards, not form fields, so not a fieldset.
    <div
      ref={viewport}
      role="group"
      aria-label={pageWords.canvas}
      // Not in the tab order: it takes focus only when the step that had it is removed.
      tabIndex={-1}
      // `overflow-clip`, not `overflow-hidden`: a box that hides its overflow still scrolls when
      // focus moves to a card outside it, and that shift is lost to the zoom and pan.
      className="relative min-h-80 flex-1 touch-none overflow-clip bg-canvas-grid"
      onPointerDown={(event) => {
        // A press on a card, a button or the controls around them (the toolbar's padding and
        // divider, the gaps between the zoom buttons) is theirs: it is neither a pan nor a click
        // on the background, and capturing it here would steal a button's click.
        if ((event.target as Element).closest("button, [data-canvas-controls]") !== null) return;
        drag.current = { x: event.clientX, y: event.clientY };
        pressedAt.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (drag.current === undefined) return;
        const delta = { x: event.clientX - drag.current.x, y: event.clientY - drag.current.y };
        drag.current = { x: event.clientX, y: event.clientY };
        setView((now) => panBy(now, delta));
      }}
      onPointerUp={(event) => {
        drag.current = undefined;
        const from = pressedAt.current;
        pressedAt.current = undefined;
        if (from === undefined || !isClick(from, event)) return;
        setSelected(undefined);
        onBackgroundClick?.();
      }}
      onPointerCancel={() => {
        drag.current = undefined;
        pressedAt.current = undefined;
      }}
      onWheel={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        setView((now) => zoomAround(now, event.deltaY < 0 ? 1.1 : 1 / 1.1, anchor));
      }}
    >
      {edit !== undefined && (
        <CanvasToolbar onAddStep={(type) => void addStep(type)} onAutoLayout={autoLayout} />
      )}
      <div
        data-testid="canvas-surface"
        style={{
          transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})`,
          transformOrigin: "0 0",
        }}
        className="absolute left-0 top-0"
      >
        <Arrows
          arrows={workflow.arrows}
          boxes={boxes}
          route={route}
          problems={problems}
          stepName={stepName}
          look={look}
        />
        {workflow.steps.map((step) => {
          const box = boxes.get(step.id);
          const first = step.id === workflow.initial;
          // An end step has no way on, so no port to drag one from. A wait's arrows each need the
          // answer that takes them, which a drop can't say, so its card's Add makes them instead.
          const noPort = step.type === "final" || step.type === "wait";
          const port = noPort ? undefined : connecting.portOf?.(step.id);
          const stepProblems = cardProblems(problems, step.id, stepName);
          return box === undefined ? null : (
            <Fragment key={step.id}>
              <StepCard
                step={step}
                box={box}
                first={first}
                selected={selected === step.id}
                outlined={outlined?.includes(step.id) === true}
                failed={failedStep === step.id}
                mark={marks?.[step.id]}
                look={look}
                current={(active ?? failedStep) === step.id}
                unreached={marks !== undefined && marks[step.id] === undefined}
                problems={stepProblems}
                focusOnMount={selectedStep === step.id}
                waysOn={waysOnFrom(step.id, workflow, boxes)}
                onSelect={() => {
                  setSelected(step.id);
                  onSelectStep?.(step.id);
                }}
                onFocus={(event) =>
                  showFocused(
                    event,
                    cardExtent(box, { start: first, problem: stepProblems !== undefined }),
                  )
                }
                connectTarget={connecting.targetOf(step.id)}
              />
              {port !== undefined && (
                <ConnectPort
                  stepId={step.id}
                  box={box}
                  handlers={port}
                  dragging={connecting.connecting?.from === step.id}
                />
              )}
            </Fragment>
          );
        })}
        {connecting.connecting !== undefined && (
          <ConnectLine connecting={connecting.connecting} boxes={boxes} />
        )}
        <PointOfLight
          target={activeDot === undefined ? undefined : dotCentre(activeDot.box, look)}
          color={activeDot === undefined ? "" : DOT_VAR[activeDot.mark]}
          glow={look === "run" ? RUN_LIGHT_GLOW : undefined}
        />
      </div>
      <div data-canvas-controls className="absolute bottom-3 left-3 flex flex-col gap-1">
        <Button
          variant="secondary"
          size="sm"
          icon={<PlusIcon />}
          label={pageWords.zoomIn}
          onClick={() => setView((now) => zoomAround(now, 1.25, centre()))}
        />
        <Button
          variant="secondary"
          size="sm"
          icon={<MinusIcon />}
          label={pageWords.zoomOut}
          onClick={() => setView((now) => zoomAround(now, 0.8, centre()))}
        />
        <Button
          variant="secondary"
          size="sm"
          icon={<MaximiseIcon />}
          label={pageWords.fit}
          onClick={fitAll}
        />
      </div>
    </div>
  );
}

/**
 * Where the page asks focus to go on the canvas: the card of `step`, or the canvas itself when it
 * is `undefined` or not there. Each new object asks again.
 */
export interface CanvasFocus {
  readonly step: string | undefined;
}

/** What the canvas's toolbar asks of the page. */
export interface CanvasEdit {
  /**
   * Adds a step of the kind at the place, with an arrow from the step `from` when one is given;
   * resolves to its id, or `undefined` when it wasn't added.
   */
  readonly addStep: (
    type: "task" | "wait",
    at: { readonly x: number; readonly y: number },
    from?: string,
  ) => Promise<string | undefined>;
  /** Forgets the steps' places, so each takes the automatic one; resolves to whether it did. */
  readonly autoLayout: () => Promise<boolean>;
  /**
   * Adds an arrow on done from one step to another, after its other arrows; resolves to whether it
   * did. Absent where the host can't change arrows, so the cards have no ports.
   */
  readonly connect?: ((from: string, to: string) => Promise<boolean>) | undefined;
}

/** How far the pointer may move between press and release for a click, in px; further is a pan. */
const CLICK_SLOP = 4;

/** Whether a press and its release were a click, not a drag. */
function isClick(from: { x: number; y: number }, to: { clientX: number; clientY: number }) {
  return Math.hypot(to.clientX - from.x, to.clientY - from.y) <= CLICK_SLOP;
}
