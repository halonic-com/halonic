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
   * When local only changed after the engine started, for a start or a chat turn (HAL-22558):
   * the engine needs a restart to use it. The refusal's own message is its id, for the log
   * (HAL-22325), so it never reaches the caller.
   */
  readonly localOnlyChanged: NothingLiveRefusal;
}

/**
 * The executor a local engine gives its server: a start that names no version
 * (Studio's Run and Run now, a served run) reads the version a routine tick
 * would read now, so it records which version it ran and a later saved change
 * reaches it (HAL-22229). The server's start routes never pass a version, so a
 * caller can't pick one. A chat turn first checks `localOnlyKept`; everything
 * else goes to `executor` as it is. Shared by
 * the agent host's engine role and `halonic serve` (HAL-22248).
 *
 * @param runVersion the version a run started now reads; `null` while nothing is live
 * @param refusals the words of a start refused while nothing is live or because local only changed
 * @param localOnlyKept throws a `local-only-changed` refusal once local only changed since the
 * engine started; a chat turn checks it first, as its model and executor still follow the old
 * setting (HAL-22558)
 * @throws from `start` a `conflict` in `refusals`' words when nothing is live, as after Turn on
 * history before a first version, or the version changes local only, so no run is recorded and
 * the server answers 409; from `chatTurn` the same `conflict` once local only changed, so no
 * provider is called
 */
export function startsOnRunVersion(
  executor: RunExecutor,
  runVersion: () => Promise<RunVersion | null>,
  refusals: StartRefusals,
  localOnlyKept: () => Promise<void>,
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
    chatTurn: async (request) => {
      try {
        await localOnlyKept();
      } catch (error) {
        throw inCallerWords(error, refusals);
      }
      return await executor.chatTurn(request);
    },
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
