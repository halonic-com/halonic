import type { AfterCloseViewProps } from "@halonicjs/studio-feature-inbox/api";
import { Button } from "@halonicjs/studio-kit";
import { engineWordsOf, isUntrustedRefusal, StartFailedCallout } from "@halonicjs/studio-shell";
import { useEffect, useRef, useState } from "react";
import { SUPPORT_HUB } from "../first-run.ts";
import type { FirstRunStart } from "../first-run-start.ts";
import { afterWinWords } from "../first-run-words.ts";

/** Props for {@link AfterWinView}: the Inbox's, and the first run's start, which runs it again. */
export interface AfterWinViewProps extends AfterCloseViewProps {
  readonly start: Pick<
    FirstRunStart,
    "canStart" | "runAgain" | "canReview" | "review" | "onTrusted"
  >;
}

/**
 * The Inbox's empty pane once "You did it" closes (`first-run.you-did-it-run-again`, first-run-flow
 * 6), or under the Needs you list in a one-pane Inbox, which has no empty pane
 * (`inbox.answered-view-close-one-pane`): the Inbox's empty line with **Run again**, which starts
 * Support reply with Sam's email and opens the new run's page. Where the app can't start a run or
 * open its page, only the line shows.
 * A run that doesn't start says why in the run page's Callout (C533-1), which takes focus, so a
 * screen reader reads it: the Inbox gives this view no announcer, unlike the run page. The Callout
 * stays while **Try again** is pending, busy and keeping focus, and a refusal because the workspace
 * isn't trusted offers **Review**, after which focus goes to **Run again** (C144 RT1).
 */
export function AfterWinView({ start, openItem }: AfterWinViewProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ readonly error: unknown }>();
  // A ref, so two clicks in the same render still start one run.
  const pending = useRef(false);
  const runAgainButton = useRef<HTMLButtonElement>(null);
  const untrusted = problem !== undefined && isUntrustedRefusal(problem.error);
  // Trusted from the status bar: the refusal is stale, and focus stays where the person trusted it.
  useEffect(() => {
    if (!untrusted) return;
    return start.onTrusted(() => setProblem(undefined));
  }, [start, untrusted]);
  const begin = async () => {
    if (openItem === undefined || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const runId = await start.runAgain();
      setProblem(undefined);
      openItem({ kind: "run", hub: SUPPORT_HUB, id: runId });
    } catch (error) {
      console.error("Run again after the first run", error);
      setProblem({ error });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const review = async () => {
    if ((await start.review()) !== "trusted") return;
    setProblem(undefined);
    runAgainButton.current?.focus();
  };
  return (
    <section className="m-auto flex max-w-column flex-col items-center gap-3 p-6">
      {/* Centre only the line: a wrapping failure Callout keeps its own start alignment. */}
      <p className="text-center text-body text-fg-muted">{afterWinWords.empty}</p>
      {start.canStart && openItem !== undefined && (
        <Button ref={runAgainButton} variant="secondary" busy={busy} onClick={() => begin()}>
          {afterWinWords.runAgain}
        </Button>
      )}
      {problem === undefined ? null : (
        <StartFailedCallout
          error={problem.error}
          notAnswering={engineWordsOf({}).notAnswering}
          tryAgain={() => begin()}
          takeFocus
          review={start.canReview ? () => void review() : undefined}
        />
      )}
    </section>
  );
}
