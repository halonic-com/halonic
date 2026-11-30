import type { RunVersion } from "@halonicjs/events";
import type { RunExecutor } from "@halonicjs/ports";
import { KindedError } from "@halonicjs/std";

/**
 * The executor the engine role gives its server: a start that names no version
 * (Studio's Run and Run now) reads the version a routine tick would read now.
 * Without it the engine's own default was the files as they were when it
 * opened, so a change saved later never reached a run (HAL-22229).
 * Everything else goes to `executor` as it is.
 * Its twin is `startsOnLiveVersion` in `apps/cli/src/commands/serve/live-version-runs.ts`
 * for `halonic serve`: a change to one belongs in the other.
 *
 * @param runVersion the version a run started now reads; `null` while nothing is live
 * @throws from `start` a `conflict` in Studio's words when nothing is live, as after Turn on
 * history before a first version (HAL-22248), so no run is recorded and the server answers 409
 */
export function startsOnRunVersion(
  executor: RunExecutor,
  runVersion: () => Promise<RunVersion | null>,
): RunExecutor {
  const cancel = executor.cancel?.bind(executor);
  return {
    id: executor.id,
    start: async (request) => {
      if (request.version !== undefined) return await executor.start(request);
      const version = await runVersion();
      if (version === null)
        throw new KindedError("conflict", "Nothing is live yet, so there is nothing to run.", {
          fix: "Create a first version, then try again.",
        });
      return await executor.start({ ...request, version });
    },
    startAgent: (request) => executor.startAgent(request),
    send: (runId, event, payload, options) => executor.send(runId, event, payload, options),
    subscribe: (runId, afterSeq, listener) => executor.subscribe(runId, afterSeq, listener),
    ...(cancel === undefined ? {} : { cancel }),
    chatTurn: (request) => executor.chatTurn(request),
  };
}
