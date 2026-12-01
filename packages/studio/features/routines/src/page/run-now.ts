import { copyText, type ToastMessage, type ToastStore } from "@halonicjs/studio-kit";
import {
  engineWordsOf,
  errorReasonFor,
  isUntrustedRefusal,
  startFailureOf,
  withFullStop,
} from "@halonicjs/studio-shell";
import {
  EngineNotAnswering,
  type RoutinesHost,
  type RoutineView,
  type RunNowRefusal,
} from "../api.ts";
import { cantStartWords } from "../cant-start.ts";
import { failureReason, runNowWords } from "./page-words.ts";

/** The routine facts a Run now toast names. */
export type RunNowRoutine = Pick<
  RoutineView,
  "hubId" | "id" | "name" | "target" | "targetName" | "enabled"
>;

/** The one sentence a refusal is shown as. */
function refusalSentence(refusal: RunNowRefusal, routine: RunNowRoutine): string {
  switch (refusal.reason) {
    case "signed-out":
      return runNowWords.signedOut(refusal.account);
    case "not-trusted":
      return runNowWords.notTrusted(routine.name);
    case "target-not-found":
      // The sentence the list row and the Starts card give too (HAL-15082).
      return cantStartWords.refused(
        cantStartWords.targetMissing(routine.target.id, routine.target.kind),
      );
    case "target-never-live":
      return runNowWords.targetNeverLive(routine.targetName);
    case "target-in-trash":
      return runNowWords.targetInTrash(routine.targetName);
  }
}

/**
 * Starts the routine's target now (flow-routines 3.8) and says what happened with a toast: a
 * started run offers **Open run**; a refusal or a start that failed stays until it is dismissed
 * ({@link startFailedToast}). A host without an engine has no Run now, so there is nothing to start.
 */
export async function runRoutineNow(
  host: RoutinesHost,
  toasts: ToastStore | null,
  routine: RunNowRoutine,
  openRun: ((runId: string) => void) | undefined,
  /** Set on the start that follows trusting the workspace, so a second refusal can't loop. */
  trustedJustNow = false,
): Promise<void> {
  if (host.runNow === undefined) return;
  try {
    const result = await host.runNow(routine);
    if (result.started) {
      toasts?.show({
        tone: "success",
        title: runNowWords.started(routine.name, result.shortId),
        // Run now starts a routine that is off without turning it on (C587 #4).
        ...(routine.enabled ? {} : { text: runNowWords.staysOff }),
        ...(openRun && {
          action: { label: runNowWords.openRun, onClick: () => openRun(result.runId) },
        }),
      });
      return;
    }
    await refused(host, toasts, routine, openRun, trustedJustNow, result.refusal);
  } catch (error) {
    // The engine reads trust again itself, so it may refuse what the page's last check let
    // through: that refusal opens the same gate, where this window can ask (HAL-22502).
    if (isUntrustedRefusal(error) && host.askTrust !== undefined) {
      const refusal = { reason: "not-trusted" } as const;
      await refused(host, toasts, routine, openRun, trustedJustNow, refusal);
      return;
    }
    toasts?.show(
      startFailedToast(error, routine, () =>
        runRoutineNow(host, toasts, routine, openRun, trustedJustNow),
      ),
    );
  }
}

/**
 * Says a refusal: a workspace that isn't trusted opens its one gate instead of a toast, once, and
 * starts the routine again when it is trusted; Not now, or a second refusal, leaves the toast.
 */
async function refused(
  host: RoutinesHost,
  toasts: ToastStore | null,
  routine: RunNowRoutine,
  openRun: ((runId: string) => void) | undefined,
  trustedJustNow: boolean,
  refusal: RunNowRefusal,
): Promise<void> {
  if (refusal.reason === "not-trusted" && host.askTrust !== undefined && !trustedJustNow) {
    if ((await host.askTrust()) === "trusted") {
      return runRoutineNow(host, toasts, routine, openRun, true);
    }
  }
  toasts?.show({
    tone: "danger",
    title: refusalSentence(refusal, routine),
    sticky: true,
    ...signInStep(host.signIn?.bind(host), toasts, refusal),
  });
}

/**
 * The toast of a start that failed (UX check S3 and S5, HAL-12390): "Couldn't start *Daily*.", then
 * the reason with the next step and its command after it, as the Run panel's shared start-failure
 * line has them (`startFailureOf`). So the window's refusal keeps its own words, only an engine
 * that can't be reached says it isn't answering, in the words for where Studio runs, and a failure
 * without a reason says Halonic can't explain it (RT3 and RT4 of HAL-15304). A toast has no room for a CommandBox, so the
 * command ends the line and **Copy command** copies it; a start that may work a second time, such
 * as a workspace another Halonic was running, offers **Try again**.
 */
function startFailedToast(
  error: unknown,
  routine: RunNowRoutine,
  tryAgain: () => Promise<void>,
): ToastMessage {
  const { notAnswering } = engineWordsOf({});
  const { fix, command, tryAgain: mayWork } = startFailureOf(error, notAnswering);
  // The toast's text is a sentence of its own, so the reason keeps its capital, unlike the shared
  // line's, which follows a lead's colon.
  const reason =
    error instanceof EngineNotAnswering ? notAnswering : withFullStop(errorReasonFor(error));
  const text = [reason, fix === undefined ? undefined : withFullStop(fix), command]
    .filter((part) => part !== undefined)
    .join(" ");
  const copyCommand =
    command === undefined
      ? undefined
      : {
          label: runNowWords.copyCommand,
          onClick: () => void copyText(command),
          keepOpen: true,
        };
  const retry = mayWork
    ? { label: runNowWords.tryAgain, onClick: () => void tryAgain() }
    : undefined;
  const [action, secondAction] = [retry, copyCommand].filter((one) => one !== undefined);
  return {
    tone: "danger",
    title: runNowWords.couldntStart(routine.name),
    text,
    sticky: true,
    ...(action && { action }),
    ...(secondAction && { secondAction }),
  };
}

/** **Sign in with Google** on a signed-out refusal, where the host can run the sign-in. */
function signInStep(
  signIn: RoutinesHost["signIn"],
  toasts: ToastStore | null,
  refusal: RunNowRefusal,
): Pick<ToastMessage, "action"> {
  if (refusal.reason !== "signed-out" || signIn === undefined) return {};
  const { account } = refusal;
  return {
    action: {
      label: runNowWords.signIn,
      onClick: () => {
        signIn(account).catch((error: unknown) => {
          toasts?.show({
            tone: "danger",
            title: runNowWords.couldntSignIn(account),
            text: failureReason(error),
          });
        });
      },
    },
  };
}
