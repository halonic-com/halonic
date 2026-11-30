import type { RemoteControl, RemoteState } from "@halonicjs/ports";
import { useEffect, useState } from "react";
import { followRemote } from "./remote-state.ts";

/**
 * The latest snapshot of `remote.state()`, or `undefined` before the first one or without a host.
 * A stream that fails throws in render, so the view's error boundary shows it.
 */
export function useRemoteState(remote: RemoteControl | undefined): RemoteState | undefined {
  const [state, setState] = useState<RemoteState>();
  const [failed, setFailed] = useState<{ error: unknown }>();
  useEffect(() => {
    if (remote === undefined) return;
    return followRemote(remote, setState, (error) => {
      if (error !== undefined) setFailed({ error });
    });
  }, [remote]);
  if (failed !== undefined) throw failed.error;
  return state;
}
