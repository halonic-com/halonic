import { useToastStore } from "@halonicjs/studio-kit";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { AgentRef, AgentsHost } from "../api.ts";
import type { Announce } from "./try-it-ends.ts";
import { type TryItChat, TryItSession } from "./try-it-session.ts";

/** What {@link useTryItChat} needs. */
export interface TryItChatOptions {
  readonly host: AgentsHost;
  readonly agent: AgentRef;
  /** The agent's name now, for what is announced. */
  readonly name: string;
  /** Reads a sentence out through the shell's announcer. */
  readonly announce: Announce;
}

/**
 * Drives one Try it chat on the agents host through a {@link TryItSession}: the session opens with
 * the page and closes with it, which stops a reply.
 */
export function useTryItChat({ host, agent, name, announce }: TryItChatOptions): TryItChat {
  const toasts = useToastStore();
  const said = useRef({ name, announce, toasts });
  said.current = { name, announce, toasts };
  const { hubId, id } = agent;
  const session = useMemo(
    () =>
      new TryItSession({
        host,
        agent: { hubId, id },
        said: () => said.current,
        toasts: () => said.current.toasts,
      }),
    [host, hubId, id],
  );
  useEffect(() => {
    session.start();
    return () => session.close();
  }, [session]);
  const state = useSyncExternalStore(session.subscribe, session.getState);
  return useMemo(
    () => ({
      ...state,
      mayStart: session.mayStart,
      askTrust: session.askTrust,
      send: session.send,
      stop: session.stop,
      tryAgain: session.tryAgain,
    }),
    [state, session],
  );
}
