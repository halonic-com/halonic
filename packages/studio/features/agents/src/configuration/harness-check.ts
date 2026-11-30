import { type AgentHarnessId, type AgentRef, type AgentsHost, agentHarnessIds } from "../api.ts";
import type { HarnessCheck } from "./harness-strip.ts";

/** What the checks found of each program; a program not checked yet is absent. */
export type HarnessChecks = Partial<Record<AgentHarnessId, HarnessCheck>>;

/** What {@link watchHarnessCheck} hands on: the answers so far, and whether a check is out. */
export interface HarnessCheckFindings {
  readonly found: HarnessChecks;
  readonly checking: boolean;
}

/**
 * The last answers for each host and agent, kept while Studio is open, so the next visit to a
 * Harness page shows them at once while it checks again (flow-agents 5.3 rule 5). By agent, as
 * each agent has its own sign-in (HAL-6351). Weak, so a host that is gone takes its answers with it.
 */
const lastFound = new WeakMap<AgentsHost, Map<string, KeptChecks>>();

/** Answers kept for an agent, with the number of the check that got them. */
interface KeptChecks {
  readonly started: number;
  readonly found: HarnessChecks;
}

/** Numbers every check in this Studio, so an older answer never replaces a newer kept one. */
let checksStarted = 0;

/** The answers kept for the agent (`hubId/id`), or none. */
export function keptFor(host: AgentsHost, agent: string): HarnessChecks {
  return lastFound.get(host)?.get(agent)?.found ?? {};
}

/**
 * What hears an agent's new answers, by host and agent: the Try it chat and the Harness page each
 * check, and a **Check again** on one shows on the other too.
 */
const hearers = new WeakMap<AgentsHost, Map<string, Set<() => void>>>();

/** Calls `hear` whenever the agent (`hubId/id`) gets new answers; returns how to stop. */
function hearAnswers(host: AgentsHost, agent: string, hear: () => void): () => void {
  const byAgent = hearers.get(host) ?? new Map<string, Set<() => void>>();
  hearers.set(host, byAgent);
  const forAgent = byAgent.get(agent) ?? new Set<() => void>();
  byAgent.set(agent, forAgent);
  forAgent.add(hear);
  return () => forAgent.delete(hear);
}

/** Keeps `found` for the agent, unless a check that started later already kept its answers. */
function keep(host: AgentsHost, agent: string, kept: KeptChecks): void {
  const byAgent = lastFound.get(host) ?? new Map<string, KeptChecks>();
  const before = byAgent.get(agent);
  if (before !== undefined && before.started > kept.started) return;
  byAgent.set(agent, kept);
  lastFound.set(host, byAgent);
  for (const hear of hearers.get(host)?.get(agent) ?? []) hear();
}

/** The programs the host checks; Halonic is built in and needs no check. */
const checkedIds = agentHarnessIds.filter((each) => each !== "halonic");

/** The words of a throw, for the "Couldn't check" line. */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A running {@link watchHarnessCheck}. */
export interface HarnessCheckWatch {
  /** Asks the host again; resolves when the answers are in, and never rejects. */
  readonly check: () => Promise<void>;
  /** Stops hearing answers and drops any check still on its way. */
  readonly stop: () => void;
}

/**
 * Checks Claude Code and Codex on this computer at once and on `check`, starting from the last
 * answers this Studio got for the agent, and hands `show` each new state. A program whose check
 * throws is `unreachable`, with the reason, and the others keep their answers.
 */
export function watchHarnessCheck(
  host: AgentsHost,
  { hubId, id }: AgentRef,
  show: (state: HarnessCheckFindings) => void,
): HarnessCheckWatch {
  const agent = `${hubId}/${id}`;
  let state: HarnessCheckFindings = { found: keptFor(host, agent), checking: false };
  const update = (change: Partial<HarnessCheckFindings>) => {
    state = { ...state, ...change };
    show(state);
  };
  // Counts the checks, so only the newest one's answer is used: a slow answer for another agent,
  // or one that arrives after the watch stopped, is dropped.
  let newestCheck = 0;
  const check = async () => {
    const mine = ++newestCheck;
    const started = ++checksStarted;
    update({ checking: true });
    const answers = await Promise.all(
      checkedIds.map((each) =>
        // A host that throws at once is caught the same as one that rejects.
        Promise.resolve()
          .then(() => host.harnessReadiness({ hubId, id }, each))
          .catch(
            (error: unknown): HarnessCheck => ({ status: "unreachable", error: reasonOf(error) }),
          ),
      ),
    );
    const next: HarnessChecks = Object.fromEntries(
      checkedIds.map((each, index) => [each, answers[index]]),
    );
    keep(host, agent, { started, found: next });
    if (mine === newestCheck) {
      // The newest answers kept, which are another check's when it started after this one.
      update({ found: keptFor(host, agent), checking: false });
    }
  };
  // Answers another check got for the agent show here too.
  const stopHearing = hearAnswers(host, agent, () => update({ found: keptFor(host, agent) }));
  void check();
  return {
    check,
    stop: () => {
      stopHearing();
      newestCheck += 1;
    },
  };
}
