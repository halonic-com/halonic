import { Callout } from "@halonicjs/studio-kit";
import { focusSectionHeading } from "@halonicjs/studio-shell";
import { useEffect, useRef, useState } from "react";
import type { AgentSandboxHost, RuntimeUpdateFacts } from "../api.ts";
import * as text from "./sandbox-text.ts";

/** The props of {@link SandboxUpdateWaiting}. */
export interface SandboxUpdateWaitingProps {
  readonly host: AgentSandboxHost;
  /** Says how a **Try again** ended: the settings container's live region. */
  readonly announce: (line: string) => void;
  /** Called once a **Try again** updated the sandbox, so the section checks it again. */
  readonly onUpdated: () => void;
}

/**
 * "The sandbox hasn't updated yet" with **Try again** (`settings.agent-sandbox-update-waiting`,
 * HAL-20594): shown while the sandbox's runtime couldn't update, read once when the section opens. Reading
 * starts nothing; only a press of **Try again** runs the update again. A host that can't say shows
 * nothing.
 */
export function SandboxUpdateWaiting({ host, announce, onUpdated }: SandboxUpdateWaitingProps) {
  const [update, setUpdate] = useState<RuntimeUpdateFacts | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    void host.runtimeUpdate?.().then(
      (facts) => {
        if (alive) setUpdate(facts);
      },
      (error: unknown) => {
        console.error("Couldn't read whether the sandbox update waits.", error);
      },
    );
    return () => {
      alive = false;
    };
  }, [host]);
  if (update?.waiting !== true) return null;
  const retry = async (): Promise<boolean> => {
    const ended = await retried(host, update);
    setUpdate(ended);
    if (ended?.waiting === true) {
      announce(text.UPDATE_STILL_WAITING);
      return false;
    }
    // The Callout goes away with its focused **Try again**: the focus goes to the section's
    // heading, not the page.
    if (anchor.current?.contains(document.activeElement)) focusSectionHeading(anchor.current);
    announce(text.UPDATE_DONE);
    onUpdated();
    return true;
  };
  return (
    <div ref={anchor}>
      <Callout
        tone="warning"
        action={{ label: text.TRY_AGAIN, busyLabel: text.UPDATING, onClick: retry }}
      >
        {update.hostStopped ? text.UPDATE_WAITING_STOPPED : text.UPDATE_WAITING_RUNNING}
      </Callout>
    </div>
  );
}

/**
 * How a **Try again** ended. One that failed to run leaves the update waiting as it was: the error goes
 * to the console, and the Callout stays with **Try again**.
 */
async function retried(
  host: AgentSandboxHost,
  waiting: RuntimeUpdateFacts,
): Promise<RuntimeUpdateFacts | null> {
  if (host.retryRuntimeUpdate === undefined) return waiting;
  try {
    return await host.retryRuntimeUpdate();
  } catch (error) {
    console.error("Retrying the sandbox update failed.", error);
    return waiting;
  }
}
