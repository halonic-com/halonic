import { Button, WarningIcon } from "@halonicjs/studio-kit";
import { useEffect, useRef } from "react";
import { MarkedText } from "./marked-text.tsx";
import { pairWords } from "./pair-words.ts";
import type { PairingFrom, PairingProblemScreen } from "./phone-pairing.ts";
import type { PhoneKeyProblem } from "./phone-tunnel.ts";

/** The problem screens drawn on their own; `typedWrong` is the typed route's screen with its error. */
export type ProblemScreenOf = Exclude<PairingProblemScreen, { screen: "typedWrong" }>;

/**
 * What a problem screen's main button does: `again` starts over on the route the pairing came from
 * (Scan again, Type a code again), for a code that is spent; `tryAgain` sends the same code again;
 * `openSettings` opens Android's settings for Halonic.
 */
export type ProblemAction = "again" | "tryAgain" | "openSettings";

/** A problem screen's words and buttons. */
export interface ProblemWords {
  readonly title: string;
  /** One paragraph each; `**Bold**` marks a control's name. */
  readonly lines: readonly string[];
  readonly action: ProblemAction;
  readonly actionLabel: string;
  /** Cancel under the main button, where the design draws it (`p-m8`, G25, G26). */
  readonly cancel: boolean;
}

/** The words of a problem screen (`p-m6` to `p-m10`, G25, G26, microcopy 28), for `computer`. */
export function problemWords(
  problem: ProblemScreenOf,
  computer: string,
  from: PairingFrom,
): ProblemWords {
  const typed = from.route === "typed";
  const again = (title: string, lines: readonly string[]): ProblemWords => ({
    title,
    lines,
    action: "again",
    actionLabel: typed ? pairWords.typeAgain : pairWords.scanAgain,
    cancel: false,
  });
  const tryAgain = (title: string, line: string, label: string): ProblemWords => ({
    title,
    lines: [line],
    action: "tryAgain",
    actionLabel: label,
    cancel: true,
  });
  switch (problem.screen) {
    case "ended":
      return again(pairWords.ended.title, [
        problem.noAllow ? pairWords.ended.bodyNoAllow(computer) : pairWords.ended.body,
      ]);
    case "used":
      return again(pairWords.used.title, [
        pairWords.used.body(computer),
        typed ? pairWords.used.nextTyped : pairWords.used.next,
      ]);
    case "refused":
      return again(pairWords.refused.title(computer), [pairWords.refused.body]);
    case "codesDifferent":
      return again(pairWords.codesDifferent.title, [pairWords.codesDifferent.body]);
    case "unreadable":
      return again(pairWords.unreadable.title(computer), [pairWords.unreadable.body]);
    case "generic":
      return again(pairWords.generic.title, [pairWords.generic.body]);
    case "cantConfirm":
      // Scan route only (G26): Scan again, with Cancel under it.
      return {
        ...again(pairWords.cantConfirm.title(computer), [pairWords.cantConfirm.body(computer)]),
        cancel: true,
      };
    case "rateLimited":
      return tryAgain(
        pairWords.rateLimited.title(computer),
        pairWords.rateLimited.body,
        pairWords.rateLimited.tryAgain,
      );
    case "unreachable":
      if (problem.phoneOffline) {
        const body = problem.wifi ? pairWords.phoneOffline.bodyWifi : pairWords.phoneOffline.body;
        return tryAgain(
          pairWords.phoneOffline.title,
          body(computer),
          pairWords.unreachable.tryAgain,
        );
      }
      return tryAgain(
        pairWords.unreachable.title(computer),
        problem.wifi ? pairWords.unreachable.bodyWifi : pairWords.unreachable.body,
        pairWords.unreachable.tryAgain,
      );
  }
}

/**
 * The words of the phone's own problem while pairing (microcopy 28), drawn like `p-m8` with Cancel
 * under the main button. Pairing again replaces an unreadable key, so Forget this computer stays
 * on the screens that know which listed computer it is.
 */
export function phoneProblemWords(problem: PhoneKeyProblem, computer: string): ProblemWords {
  const words = pairWords.phoneKeys;
  const tryAgain = pairWords.unreachable.tryAgain;
  switch (problem.kind) {
    case "no-local-network":
      return problem.askAgain
        ? {
            title: words.nearbyOff.title,
            lines: [words.nearbyOff.bodyAsk(computer)],
            action: "tryAgain",
            actionLabel: tryAgain,
            cancel: true,
          }
        : {
            title: words.nearbyOff.title,
            lines: [words.nearbyOff.bodySettings(computer)],
            action: "openSettings",
            actionLabel: pairWords.camera.openSettings,
            cancel: true,
          };
    case "key-unreadable":
      return {
        title: words.keyUnreadable.title(computer),
        lines: [words.keyUnreadable.body],
        action: "again",
        actionLabel: words.keyUnreadable.pairAgain,
        cancel: true,
      };
    case "keys-unavailable":
      return {
        title: words.keysUnavailable.title,
        lines: [words.keysUnavailable.body],
        action: "tryAgain",
        actionLabel: tryAgain,
        cancel: true,
      };
  }
}

/**
 * A pairing problem screen, under the page's "Pair with a computer" header: the amber tile, the
 * title, its line and the way on. The title takes focus when the screen shows, so TalkBack reads
 * it (strings table, Other announcements); no live region is needed.
 */
export function ProblemScreen({
  problem,
  computer,
  from,
  onAction,
  onCancel,
}: {
  readonly problem: ProblemScreenOf;
  /** The computer's own name: "Tim's laptop". */
  readonly computer: string;
  readonly from: PairingFrom;
  readonly onAction: (action: ProblemAction) => void;
  readonly onCancel: () => void;
}) {
  return (
    <ProblemLayout
      words={problemWords(problem, computer, from)}
      onAction={onAction}
      onCancel={onCancel}
    />
  );
}

/** The phone's own problem while pairing (microcopy 28), drawn as {@link ProblemScreen}. */
export function PhoneProblemScreen({
  problem,
  computer,
  onAction,
  onCancel,
}: {
  readonly problem: PhoneKeyProblem;
  readonly computer: string;
  readonly onAction: (action: ProblemAction) => void;
  readonly onCancel: () => void;
}) {
  return (
    <ProblemLayout
      words={phoneProblemWords(problem, computer)}
      onAction={onAction}
      onCancel={onCancel}
    />
  );
}

function ProblemLayout({
  words,
  onAction,
  onCancel,
}: {
  readonly words: ProblemWords;
  readonly onAction: (action: ProblemAction) => void;
  readonly onCancel: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // A new problem is a new screen, so its title is read again.
  useEffect(() => heading.current?.focus(), [words.title]);
  return (
    <div className="grid flex-1 place-items-center px-6 py-8">
      <div className="flex max-w-empty flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="mb-1 inline-grid size-14 place-items-center rounded-lg bg-attention-soft text-attention"
        >
          <span className="inline-grid size-icon-md place-items-center *:size-full">
            <WarningIcon />
          </span>
        </span>
        <h2 ref={heading} tabIndex={-1} className="text-heading text-fg focus-ring">
          {words.title}
        </h2>
        {words.lines.map((line) => (
          <p key={line} className="text-body text-fg-muted">
            <MarkedText text={line} />
          </p>
        ))}
        <div className="mt-3 flex w-full flex-col gap-2">
          <Button variant="primary" size="touch" block onClick={() => onAction(words.action)}>
            {words.actionLabel}
          </Button>
          {words.cancel ? (
            <Button variant="ghost" size="touch" block onClick={onCancel}>
              {pairWords.unreachable.cancel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
