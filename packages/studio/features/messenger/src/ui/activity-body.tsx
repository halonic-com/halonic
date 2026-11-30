import type { MessagingId } from "@halonicjs/ports";
import { decidedAt, EmptyState } from "@halonicjs/studio-kit";
import type { EngineWords } from "@halonicjs/studio-shell";
import { useEffect, useRef } from "react";
import { type ActivityView, minutesBetween } from "../activity.ts";
import { endedJustNow } from "../activity-today.ts";
import { activityWords } from "../activity-words.ts";
import type { Messenger } from "../messenger.ts";
import { EarlierRuns, NextTasks } from "./activity-lists.tsx";
import { ActivitySkeleton, PullRequests, Section, Status, TaskCard } from "./activity-parts.tsx";
import { CantReadSteps, OpenSteps, StepsList, StepsPreview } from "./activity-steps.tsx";
import type { ActivityRead } from "./use-activity.ts";
import { type StepsRead, useRunSteps } from "./use-run-steps.tsx";

/**
 * One agent's activity: its status, task or last run with its commands and thinking, pull
 * requests, Next and Earlier today; or the run's whole list of steps in its place.
 */
export function ActivityBody({
  name,
  activity,
  messenger,
  words,
  listedRun,
  onList,
}: {
  readonly name: string;
  readonly activity: ActivityRead;
  readonly messenger: Messenger;
  readonly words: EngineWords;
  /** The run whose list of steps is open; the host keeps it, since the list leads the header. */
  readonly listedRun: MessagingId | undefined;
  readonly onList: (run: MessagingId | undefined) => void;
}) {
  const now = messenger.now();
  const { view, failure, read } = activity;
  const task = stepsTask(view);
  const steps = useRunSteps(messenger, task, view?.kind === "working");
  const listing = isListing(view, listedRun);
  const list = useRef<HTMLDivElement>(null);
  // Back from the list, focus goes to the link that opened it (section 3).
  const returning = useRef(false);
  useEffect(() => {
    if (listing || !returning.current) return;
    returning.current = false;
    list.current?.querySelector<HTMLElement>("[data-open-steps]")?.focus();
  }, [listing]);
  useEffect(() => {
    if (listing) returning.current = true;
  }, [listing]);
  if (listing && task !== undefined && view !== undefined && view.kind !== "idle") {
    return (
      <StepsList
        read={steps}
        showingLast={words.showingLast}
        run={task.run}
        facts={listFacts(view)}
      />
    );
  }
  if (view === undefined && failure !== undefined) {
    return (
      <EmptyState
        tone="error"
        align="start"
        title={activityWords.cantRead(name)}
        action={{ label: activityWords.tryAgain, onClick: read }}
      />
    );
  }
  if (view === undefined) return <ActivitySkeleton />;
  return (
    <>
      {failure === undefined ? null : (
        <p className="text-small text-fg-muted">{words.showingLast}</p>
      )}
      <div ref={list} className="contents">
        <ViewBody
          view={view}
          now={now}
          steps={steps}
          showingLast={words.showingLast}
          onSteps={() => onList(task?.runId)}
        />
      </div>
      <NextTasks next={activity.next} />
      {view.kind === "ended" || view.kind === "idle" ? (
        <EarlierRuns runs={activity.earlier} />
      ) : null}
    </>
  );
}

/**
 * The run whose steps the panel reads: a working or ended run's. A queued run has none yet.
 */
function stepsTask(view: ActivityView | undefined) {
  return view?.kind === "working" || view?.kind === "ended" ? view.task : undefined;
}

/**
 * Whether the run's list of steps shows. Tied to the run, so a list that closed while the next run
 * was queued never opens again by itself when that run starts (HAL-18567 review).
 */
export function isListing(view: ActivityView | undefined, listedRun: MessagingId | undefined) {
  const task = stepsTask(view);
  return task !== undefined && listedRun === task.runId;
}

/** What the body's steps need: the run's read, the stale line, and the way into the list. */
interface StepsProps {
  readonly steps: StepsRead;
  readonly showingLast: string;
  readonly onSteps: () => void;
}

function ViewBody({
  view,
  now,
  steps,
  showingLast,
  onSteps,
}: { readonly view: ActivityView; readonly now: Date } & StepsProps) {
  if (view.kind === "idle") return <Status tone="idle" label={activityWords.idle} />;
  if (view.kind === "queued") {
    const at =
      view.queuedAt === undefined ? undefined : activityWords.queuedAt(decidedAt(view.queuedAt));
    return (
      <>
        <Status tone="idle" label={activityWords.starting} detail={at} />
        <Section title={activityWords.task}>
          <TaskCard task={view.task} state="queued" />
        </Section>
      </>
    );
  }
  if (view.kind === "ended")
    return <EndedBody view={view} now={now} steps={steps} onSteps={onSteps} />;
  const quiet = minutesBetween(view.lastActivityAt, now);
  return (
    <>
      <div className="flex flex-col gap-1">
        <Status
          tone="working"
          label={activityWords.working}
          detail={activityWords.forMinutes(minutesBetween(view.startedAt, now))}
        />
        <p className={`ps-4 text-small ${view.quiet ? "text-attention" : "text-fg-muted"}`}>
          {quiet === 0 ? activityWords.lastActivityNow : activityWords.lastActivity(quiet)}
        </p>
      </div>
      <Section title={activityWords.task}>
        <TaskCard task={view.task} state="running" />
      </Section>
      <StepsPreview read={steps} showingLast={showingLast} onOpen={onSteps} />
      <PullRequests pulls={view.pullRequests} />
    </>
  );
}

/**
 * The last run once it ended: "Idle · finished 14:09" just after, "Idle · last run ended 13:41"
 * from 10 minutes on, and "Stopped with an error · 14:09" for a failed run.
 */
function EndedBody({
  view,
  now,
  steps,
  onSteps,
}: {
  readonly view: Extract<ActivityView, { kind: "ended" }>;
  readonly now: Date;
  readonly steps: StepsRead;
  readonly onSteps: () => void;
}) {
  const finishedAt = view.task.finishedAt;
  const at = finishedAt === undefined ? "" : decidedAt(finishedAt);
  const failed = view.outcome === "failed";
  const ended =
    finishedAt !== undefined && endedJustNow(finishedAt, now)
      ? activityWords.finished
      : activityWords.lastRunEnded;
  return (
    <>
      {failed ? (
        <Status tone="failed" label={activityWords.stoppedWithError} detail={at || undefined} />
      ) : (
        <Status tone="done" label={activityWords.idle} detail={at ? ended(at) : undefined} />
      )}
      <Section title={activityWords.lastRun}>
        <TaskCard task={view.task} state={view.outcome} />
        <LastRunSteps steps={steps} onSteps={onSteps} />
      </Section>
      <PullRequests pulls={view.pullRequests} />
    </>
  );
}

/** The **Last run** card's way into its steps, or "Couldn't read the commands." with Try again. */
function LastRunSteps({ steps, onSteps }: Omit<StepsProps, "showingLast">) {
  if (steps.steps === undefined && steps.failure !== undefined) {
    return <CantReadSteps readNow={steps.readNow} />;
  }
  const count = steps.steps?.readable === true ? steps.steps.total : 0;
  if (count === 0) return null;
  return <OpenSteps label={activityWords.steps.ofLastRun(count)} onOpen={onSteps} />;
}

/**
 * The list's top line: the task and run while it goes ("HAL-18602 · run 3f9c2a"), and once it
 * ended its outcome and times ("Done · 14:02–14:09 · 7 min").
 */
function listFacts(view: Exclude<ActivityView, { kind: "idle" }>): string {
  const task = view.task;
  const run = activityWords.run(task.run);
  const name = task.onChat ? activityWords.thisChat : task.identifier;
  if (view.kind !== "ended") return name === undefined ? run : `${name} · ${run}`;
  const outcome = activityWords.outcome[view.outcome];
  const { startedAt, finishedAt } = task;
  if (startedAt === undefined || finishedAt === undefined) return `${outcome} · ${run}`;
  const times = activityWords.ran(
    decidedAt(startedAt),
    decidedAt(finishedAt),
    minutesBetween(startedAt, finishedAt),
  );
  return `${outcome} · ${times}`;
}
