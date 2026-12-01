import type { RunVersion } from "@halonicjs/events";
import type { RunExecutor } from "@halonicjs/ports";
import { KindedError } from "@halonicjs/std";
import { VersionRefusedError } from "./version-refused.ts";

/** What a refused start is told, in its caller's words. */
export interface NothingLiveRefusal {
  /** The sentence the refusal carries. */
  readonly message: string;
  /** What to do about it, when the caller words one. */
  readonly fix?: string;
}

/** A start's refusals in its caller's words, as the server shows them to Studio. */
export interface StartRefusals {
  /** While nothing is live, as after Turn on history before a first version. */
  readonly nothingLive: NothingLiveRefusal;
  /**
   * When the version turns local only on or off, which a running engine
   * can't change. The refusal's own message is its id, for the log
   * (HAL-22325), so it never reaches the caller.
   */
  readonly localOnlyChanged: NothingLiveRefusal;
}

/**
 * The executor a local engine gives its server: a start that names no version
 * (Studio's Run and Run now, a served run) reads the version a routine tick
 * would read now, so it records which version it ran and a later saved change
 * reaches it (HAL-22229). The server's start routes never pass a version, so a
 * caller can't pick one. Everything else goes to `executor` as it is. Shared by
 * the agent host's engine role and `halonic serve` (HAL-22248).
 *
 * @param runVersion the version a run started now reads; `null` while nothing is live
 * @param refusals the words of a start refused while nothing is live or because local only changed
 * @throws from `start` a `conflict` in `refusals`' words when nothing is live, as after Turn on
 * history before a first version, or the version changes local only, so no run is recorded and
 * the server answers 409
 */
export function startsOnRunVersion(
  executor: RunExecutor,
  runVersion: () => Promise<RunVersion | null>,
  refusals: StartRefusals,
): RunExecutor {
  const cancel = executor.cancel?.bind(executor);
  return {
    id: executor.id,
    start: async (request) => {
      const version = request.version ?? (await runVersion());
      if (version === null) throw conflictIn(refusals.nothingLive);
      try {
        return await executor.start({ ...request, version });
      } catch (error) {
        throw inCallerWords(error, refusals);
      }
    },
    startAgent: (request) => executor.startAgent(request),
    send: (runId, event, payload, options) => executor.send(runId, event, payload, options),
    subscribe: (runId, afterSeq, listener) => executor.subscribe(runId, afterSeq, listener),
    ...(cancel === undefined ? {} : { cancel }),
    chatTurn: (request) => executor.chatTurn(request),
  };
}

/** `error` in `refusals`' words when local only changed, else as it is. */
function inCallerWords(error: unknown, refusals: StartRefusals): unknown {
  if (!(error instanceof VersionRefusedError)) return error;
  if (error.refusal.reason !== "local-only-changed") return error;
  return conflictIn(refusals.localOnlyChanged, error);
}

/** A `conflict` that carries `words`, as the server shows a conflict's message and fix. */
function conflictIn(words: NothingLiveRefusal, cause?: unknown): KindedError {
  const fix = words.fix === undefined ? {} : { fix: words.fix };
  return new KindedError("conflict", words.message, {
    ...fix,
    ...(cause === undefined ? {} : { cause }),
  });
}
