import type { RunVersion } from "@halonicjs/events";
import type { RunExecutor } from "@halonicjs/ports";
import { KindedError } from "@halonicjs/std";

/** What a start that names no version is told while nothing is live, in its caller's words. */
export interface NothingLiveRefusal {
  /** The sentence the refusal carries. */
  readonly message: string;
  /** What to do about it, when the caller words one. */
  readonly fix?: string;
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
 * @param nothingLive the refusal's words when `runVersion` gives `null`
 * @throws from `start` a `conflict` when nothing is live, as after Turn on history
 * before a first version, so no run is recorded and the server answers 409
 */
export function startsOnRunVersion(
  executor: RunExecutor,
  runVersion: () => Promise<RunVersion | null>,
  nothingLive: NothingLiveRefusal,
): RunExecutor {
  const cancel = executor.cancel?.bind(executor);
  return {
    id: executor.id,
    start: async (request) => {
      if (request.version !== undefined) return await executor.start(request);
      const version = await runVersion();
      if (version === null) {
        const options = nothingLive.fix === undefined ? undefined : { fix: nothingLive.fix };
        throw new KindedError("conflict", nothingLive.message, options);
      }
      return await executor.start({ ...request, version });
    },
    startAgent: (request) => executor.startAgent(request),
    send: (runId, event, payload, options) => executor.send(runId, event, payload, options),
    subscribe: (runId, afterSeq, listener) => executor.subscribe(runId, afterSeq, listener),
    ...(cancel === undefined ? {} : { cancel }),
    chatTurn: (request) => executor.chatTurn(request),
  };
}
