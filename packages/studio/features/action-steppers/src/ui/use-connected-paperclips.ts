import type { AgentConnections } from "@halonicjs/studio-services";
import { useEffect, useState } from "react";
import {
  type ConnectionsRead,
  connectedPaperclips,
  desktopOnly,
} from "../review/paperclip-host.ts";

/**
 * The Paperclips the user connected, read again whenever this window's connections change, for
 * the review's `paperclips` (`action-steppers.paperclip-host`). It is `loading` until the first
 * read finishes, and `failed` when a read fails, so neither looks like "none connected". Without
 * `connections`, as in a browser, it is `desktop-only`, so no Paperclip request runs.
 */
export function useConnectedPaperclips(connections: AgentConnections | undefined): ConnectionsRead {
  const [read, setRead] = useState<ConnectionsRead>(
    connections === undefined ? desktopOnly : { kind: "loading" },
  );
  useEffect(() => {
    if (connections === undefined) {
      setRead(desktopOnly);
      return;
    }
    let live = true;
    const readAgain = () => {
      // While kept keys may still come back, a `no-key` row isn't final: the first read stays
      // `loading` until the listeners hear the keys settled.
      if (connections.keysSettled?.() === false) return;
      connections.list().then(
        (listed) => {
          if (live) setRead({ kind: "read", paperclips: connectedPaperclips(listed) });
        },
        (error: unknown) => {
          console.error("The stepper couldn't read the connections", error);
          if (live) setRead({ kind: "failed" });
        },
      );
    };
    readAgain();
    const stop = connections.subscribe(readAgain);
    return () => {
      live = false;
      stop();
    };
  }, [connections]);
  return read;
}
