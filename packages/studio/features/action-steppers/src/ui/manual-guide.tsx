import { Button, type ButtonUnavailable, Disclosure } from "@halonicjs/studio-kit";
import type { ManualForm, StepperActions, StepperView } from "../stepper-view.ts";
import { isDone, isRunning, showsManualFirst } from "../stepper-view.ts";
import { manualWords, stepLabel } from "./stepper-words.ts";

/** One step's manual form: the page, the numbered lines and how to check it worked. */
function ManualSteps({
  manual,
  openPage,
}: {
  readonly manual: ManualForm;
  readonly openPage: StepperActions["openPage"];
}) {
  const address = manual.address;
  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      {address === undefined ? null : (
        <div className="flex flex-wrap items-center gap-2">
          {/* An address has no spaces: in a flex row only `wrap-anywhere` lets it shrink and wrap. */}
          <span className="min-w-0 font-mono text-small text-fg wrap-anywhere">{address}</span>
          <Button size="sm" onClick={() => openPage(address)}>
            {manualWords.open}
          </Button>
        </div>
      )}
      <ol className="list-decimal pl-5 text-body text-fg">
        {manual.lines.map((line, index) => (
          // Two lines may read the same, so their place is their key; the list never reorders.
          <li key={index} className="wrap-break-word">
            {line}
          </li>
        ))}
      </ol>
      {manual.check === undefined ? null : (
        <p className="text-small text-fg-muted">{manualWords.check(manual.check)}</p>
      )}
    </div>
  );
}

/** Props for {@link StepByHand}. */
export interface StepByHandProps {
  readonly view: StepperView;
  readonly number: number;
  readonly actions: StepperActions;
  /** Set while any step runs: **Mark done by hand** waits for it, and says why. */
  readonly waits: ButtonUnavailable | undefined;
}

/**
 * A step's **Do it by hand** (`action-steppers.by-hand`): its manual form, open by itself when the
 * step failed, and **Mark done by hand**, which runs the step's check where
 * it has one and otherwise records it as not checked (HAL-17491 7.8). A step only Halonic's read
 * on the service can finish has none (`action-steppers.changed-check-gate`): marking it could
 * only fail.
 */
export function StepByHand({ view, number, actions, waits }: StepByHandProps) {
  const step = view.steps.find((candidate) => candidate.number === number);
  if (step === undefined || isDone(step) || step.needsServiceRead) return null;
  const openFirst = showsManualFirst(step);
  // Any step running, not only this one: steps run one at a time (`action-steppers.run`).
  const running = isRunning(view);
  return (
    // A new key when it should open by itself, since a Disclosure reads `defaultOpen` once.
    <Disclosure
      key={openFirst ? "open" : "closed"}
      summary={manualWords.step}
      openSummary={manualWords.hide}
      tone="value"
      defaultOpen={openFirst}
    >
      <ManualSteps manual={step.manual} openPage={actions.openPage} />
      <div className="px-4 pb-4">
        <Button
          unavailable={waits}
          onClick={() => {
            if (running) return;
            if (step.hasCheck) actions.checkStep(number);
            else actions.markDoneByHand(number);
          }}
        >
          {manualWords.markDone}
        </Button>
      </div>
    </Disclosure>
  );
}

/** **Do it all by hand**: the whole request's manual guide, step by step, open while the service is down. */
export function ManualGuide({
  view,
  actions,
}: {
  readonly view: StepperView;
  readonly actions: StepperActions;
}) {
  if (view.steps.length === 0) return null;
  return (
    <Disclosure
      key={view.serviceDown ? "open" : "closed"}
      summary={manualWords.stepper}
      openSummary={manualWords.hide}
      defaultOpen={view.serviceDown}
    >
      <ol className="flex flex-col gap-2">
        {view.steps.map((step) => (
          <li key={step.number}>
            <p className="px-4 text-small text-fg-muted">
              {stepLabel(step.number, view.steps.length)}
            </p>
            <ManualSteps manual={step.manual} openPage={actions.openPage} />
          </li>
        ))}
      </ol>
    </Disclosure>
  );
}
