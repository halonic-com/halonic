import { sandboxStartWords } from "@halonicjs/app";
import { cantRunWords } from "@halonicjs/studio-feature-runs/api";
import { detailsOf, engineReasonFor, engineWordsOf, isUnexplained } from "@halonicjs/studio-shell";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentSandboxHost } from "../api.ts";
import { outcomeLine } from "./sandbox-callout.ts";
import {
  afterResult,
  checkedAtLabel,
  type KeptAccess,
  type SandboxCheckFacts,
  type SandboxDownload,
  type SandboxFacts,
  type SandboxOutcome,
  type SandboxResult,
  type SandboxRunning,
  SETUP_TIME_LIMIT_MS,
  sandboxView,
} from "./sandbox-state.ts";
import * as text from "./sandbox-text.ts";
import { useOnline } from "./use-online.tsx";

/** The last check each host answered, so reopening Settings shows it at once while a new check runs. */
const lastChecks = new WeakMap<AgentSandboxHost, SandboxCheckFacts>();

/** What the section can do: each starts only when the person presses its button. */
export interface AgentSandboxControls {
  readonly facts: SandboxFacts;
  /** Set up, or repair when the check says part of it is missing. */
  readonly setUp: () => void;
  readonly remove: () => void;
  readonly checkAgain: () => void;
}

/**
 * The state of Settings › Agent sandbox over a host (`settings.agent-sandbox-section`): the host's
 * check when the section opens, a setup or removal only on a press, and the time limit,
 * which says so and leaves the command running (SB3).
 */
export function useAgentSandbox(
  host: AgentSandboxHost | undefined,
  place: SandboxFacts["place"],
  announce: (line: string) => void,
): AgentSandboxControls {
  const remembered = host === undefined ? undefined : lastChecks.get(host);
  const [check, setCheck] = useState<SandboxCheckFacts>(remembered ?? { state: "checking" });
  const [rechecking, setRechecking] = useState(remembered !== undefined);
  const [running, setRunning] = useState<SandboxRunning | null>(null);
  const [outcome, setOutcome] = useState<SandboxResult | null>(null);
  const [updatesOverdue, setUpdatesOverdue] = useState(false);
  const [defaultDistro, setDefaultDistro] = useState(false);
  const online = useOnline();
  const alive = useRef(true);
  const busy = useRef(false);
  // The container passes a new `announce` on every render; the effects must not restart for it.
  const announceRef = useRef(announce);
  announceRef.current = announce;
  // The poll of the command that runs; a new press or leaving Settings stops following it.
  const following = useRef<AbortController | null>(null);
  // Each press gets a number, so a result that arrives after the time limit still counts, but one
  // from an earlier press doesn't overwrite a newer one.
  const press = useRef(0);

  const readCheck = useCallback(async (): Promise<SandboxCheckFacts> => {
    if (host === undefined) return { state: "unknown", reason: "no agent host is running." };
    try {
      return await host.check();
    } catch (error) {
      const reason = `${reasonOf(error)}.`;
      return { state: "unknown", reason, ...detailsFor(text.cannotCheck(reason), error) };
    }
  }, [host]);

  const run = useCallback(
    async (verb: SandboxRunning["verb"], joining = false) => {
      if (host === undefined || busy.current) return;
      busy.current = true;
      const mine = ++press.current;
      following.current?.abort();
      const follow = new AbortController();
      following.current = follow;
      const current = () => alive.current && press.current === mine;
      setOutcome(null);
      setRunning({ verb, step: joining ? "running" : "elevating" });
      const limit = () =>
        verb === "remove"
          ? undefined
          : setTimeout(() => {
              if (!current()) return;
              // The command isn't stopped: a Try again joins it in the host.
              busy.current = false;
              setRunning(null);
              setOutcome({ kind: "setup", how: "timed-out", repairing: verb === "repair" });
            }, SETUP_TIME_LIMIT_MS);
      let timer = limit();
      const onDownload = (download: SandboxDownload) => {
        // A download that moves isn't stuck: the setup's limit counts from its last step.
        clearTimeout(timer);
        timer = limit();
        if (current()) setRunning({ verb, step: "running", download });
      };
      const ended = await runCommand(
        host,
        verb,
        { joining, onDownload },
        follow.signal,
        readCheck,
        () => {
          clearTimeout(timer);
          if (current()) setRunning({ verb, step: "checking" });
        },
      );
      clearTimeout(timer);
      if (!current() || ended === undefined) return;
      busy.current = false;
      setRunning(null);
      setOutcome(resultOf(ended, verb));
      setCheck((now) => ended.check ?? afterResult(ended.outcome as SandboxOutcome, now));
      const line = endedLine(verb, ended, joining);
      if (line !== null) announceRef.current(line);
    },
    [host, readCheck],
  );

  useEffect(() => {
    alive.current = true;
    void readCheck().then((facts) => {
      if (host !== undefined && facts.state !== "unknown") lastChecks.set(host, facts);
      if (!alive.current) return;
      setCheck(facts);
      setRechecking(false);
    });
    // Never blocks: a host that can't say, or a failure, shows no warning here, about updates or
    // the default distro.
    void host?.securityUpdates?.().then(
      (facts) => {
        if (!alive.current) return;
        setUpdatesOverdue(facts?.overdue === true);
        setDefaultDistro(facts?.isDefaultDistro === true);
      },
      (error: unknown) => {
        console.error("Couldn't read whether security updates are overdue.", error);
      },
    );
    // A setup or removal that began before Settings opened shows as running and is followed,
    // never started: opening Settings sends no command.
    void host?.running().then(
      (verb) => {
        if (alive.current && verb !== null) void run(verb, true);
      },
      (error: unknown) => {
        console.error("Couldn't read whether a sandbox setup is running.", error);
      },
    );
    return () => {
      alive.current = false;
      following.current?.abort();
      // A press that was following the command is over; the next mount starts fresh.
      press.current++;
      busy.current = false;
    };
  }, [host, readCheck, run]);

  return {
    facts: {
      available: host?.available ?? false,
      place,
      check,
      running,
      outcome,
      rechecking,
      securityUpdatesOverdue: updatesOverdue,
      defaultDistro,
      offlineSetup: host?.setupDownloads === true && !online,
    },
    setUp: () => void run(check.state === "needs-repair" ? "repair" : "setup"),
    remove: () => void run("remove"),
    checkAgain: () => {
      if (rechecking) return;
      setOutcome(null);
      setRechecking(true);
      void readCheck().then((facts) => {
        if (!alive.current) return;
        setRechecking(false);
        setCheck(facts);
        if (host !== undefined && facts.state !== "unknown") lastChecks.set(host, facts);
        announceRef.current(checkedLine(facts));
      });
    },
  };
}

/**
 * What a **Check again** says in the live region: "Sandbox checked: ready. Checked today at 09:12.",
 * or the state it found.
 */
function checkedLine(facts: SandboxCheckFacts): string {
  if (facts.state === "ready")
    return text.announceChecked(`ready. Checked ${checkedAtLabel(facts.checkedAt, new Date())}.`);
  if (facts.state === "unavailable") return notAvailableLine(facts.code);
  return text.announceChecked(leadOf(facts));
}

/**
 * A check that found the sandbox Not available, said as the start check's **Check again** says it,
 * since both draw the same lines (C701-1, C711-1). Those lines take the place of the lead, which
 * is empty.
 */
function notAvailableLine(code: string): string {
  return cantRunWords.checkedRefused(sandboxStartWords(code).reason);
}

/**
 * The first line of a state. A check that couldn't run may put its line in a Callout, which leaves
 * the lead empty; the live region says it all the same.
 */
function leadOf(check: SandboxCheckFacts): string {
  if (check.state === "unknown") return text.cannotCheck(check.reason);
  return sandboxView({ available: true, place: "app", check, running: null, outcome: null }).lead;
}

/** What the live region says when a press ends: a removal's result, or a setup that left it Ready. */
function endedLine(verb: SandboxRunning["verb"], ended: Ended, joining: boolean): string | null {
  if (verb === "remove") return removalLine(ended, !joining);
  if (ended.check?.state !== "ready") return null;
  return text.announceReady(checkedAtLabel(ended.check.checkedAt, new Date()));
}

/**
 * What a removal left, said once for a screen reader (HAL-15091): the Callout's line, or, when it
 * worked, "Sandbox removed." and the first line of the state it left (HAL-15430). After a press
 * the section moves focus to the Callout, which says its own line, so the live region says only
 * what the Callout doesn't: nothing for a failure, the state's first line for a removal that
 * worked (C574, HAL-15438).
 */
function removalLine(ended: Ended, focused: boolean): string | null {
  if (ended.check === undefined) return focused ? null : outcomeLine(ended.outcome);
  if (ended.outcome !== null) return focused ? null : outcomeLine(ended.outcome);
  const { check } = ended;
  const lead = check.state === "unavailable" ? notAvailableLine(check.code) : leadOf(check);
  return focused ? lead : text.announceRemoved(lead, ended.keptAccess);
}

/**
 * What the section shows: a removal that worked says so in a note (C575, HAL-15432), and whether
 * it kept some access (HAL-15761, HAL-15836).
 */
function resultOf(ended: Ended, verb: SandboxRunning["verb"]): SandboxResult | null {
  if (verb === "remove" && ended.outcome === null) {
    const kept = ended.keptAccess;
    return { kind: "remove", how: "removed", ...(kept === undefined ? {} : { keptAccess: kept }) };
  }
  return asVerb(ended.outcome, verb);
}

/**
 * The host can't tell a repair from a setup when it reports the time limit or an earlier helper
 * still running; the press can, so a repair reads in a repair's words.
 */
function asVerb(
  outcome: SandboxOutcome | null,
  verb: SandboxRunning["verb"],
): SandboxOutcome | null {
  if (outcome?.kind !== "setup" || (outcome.how !== "timed-out" && outcome.how !== "still-running"))
    return outcome;
  return { ...outcome, repairing: verb === "repair" };
}

/** Why a host command failed, without its closing full stop; the raw error never shows. */
function reasonOf(error: unknown): string {
  return engineReasonFor(error, engineWordsOf({}).notAnswering).replace(/\.+$/, "");
}

/** For an internal error only, what **Copy details** puts on the clipboard under `line` (F13). */
function detailsFor(line: string, error: unknown): { details?: string } {
  return isUnexplained(error) ? { details: detailsOf(line, error) } : {};
}

/**
 * What a setup, repair or removal left: the failure if there was one, else the check that
 * followed, and for a removal that worked whether it kept some access (`keptAccess`).
 */
type Ended =
  | {
      readonly outcome: SandboxOutcome;
      readonly check?: undefined;
      readonly keptAccess?: undefined;
    }
  | {
      readonly outcome: SandboxOutcome | null;
      readonly check: SandboxCheckFacts;
      readonly keptAccess?: KeptAccess;
    };

/**
 * Runs the host's command until it ends, or, when `joining`, follows the one that already runs
 * without starting another; then, if it worked, the check that follows it (`onChecking` says the
 * check began). A setup whose check doesn't pass failed its check, except a check that says
 * Windows must restart (`restart-needed`): that is not a failure, so it carries no outcome and the
 * section shows Restart needed. Undefined when `signal` aborted.
 */
async function runCommand(
  host: AgentSandboxHost,
  verb: SandboxRunning["verb"],
  how: { readonly joining: boolean; readonly onDownload: (download: SandboxDownload) => void },
  signal: AbortSignal,
  readCheck: () => Promise<SandboxCheckFacts>,
  onChecking: () => void,
): Promise<Ended | undefined> {
  const removing = verb === "remove";
  let command: Promise<SandboxResult | null | undefined>;
  if (how.joining) command = host.follow(removing ? "remove" : "setup", { signal });
  else if (removing) command = host.remove({ signal });
  else command = host.setUp({ signal, onDownload: how.onDownload });
  const ended = await command.catch((error: unknown): SandboxOutcome => {
    const reason = `${reasonOf(error)}.`;
    const line = removing ? text.removeFailed(reason) : text.failedSetUp(reason);
    return {
      kind: removing ? "remove" : "setup",
      how: "failed",
      reason,
      ...detailsFor(line, error),
    };
  });
  if (ended === undefined) return undefined;
  if (ended !== null && ended.how !== "removed") return { outcome: ended };
  const kept: { keptAccess?: KeptAccess } = ended?.keptAccess
    ? { keptAccess: ended.keptAccess }
    : {};
  onChecking();
  const check = await readCheck();
  if (removing || check.state === "ready" || check.state === "restart-needed")
    return { outcome: null, check, ...kept };
  const outcome: SandboxOutcome = {
    kind: "setup",
    how: "check_failed",
    reason: failedCheckReason(check),
  };
  return { outcome, check: afterResult(outcome, check) };
}

/** Why the check after a setup didn't pass: 23.3's reason for its code, never the check's sentence. */
function failedCheckReason(check: SandboxCheckFacts): string {
  if (check.state === "unavailable") return sandboxStartWords(check.code).reason;
  return "reason" in check ? check.reason : text.STILL_NEEDS_SETUP;
}
