import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentsHost } from "../api.ts";
import {
  type HarnessCheckFindings,
  type HarnessCheckWatch,
  keptFor,
  watchHarnessCheck,
} from "./harness-check.ts";

/** What {@link useHarnessCheck} hands the Harness page. */
export interface HarnessCheckState extends HarnessCheckFindings {
  /** Asks the host again; resolves when the answers are in, and never rejects. */
  readonly check: () => Promise<void>;
}

/** Claude Code and Codex on this computer, checked while the page is open; see {@link watchHarnessCheck}. */
export function useHarnessCheck(host: AgentsHost, hubId: string, id: string): HarnessCheckState {
  const [findings, setFindings] = useState<HarnessCheckFindings>(() => ({
    found: keptFor(host, `${hubId}/${id}`),
    checking: false,
  }));
  const watch = useRef<HarnessCheckWatch | undefined>(undefined);
  useEffect(() => {
    const started = watchHarnessCheck(host, { hubId, id }, setFindings);
    watch.current = started;
    return started.stop;
  }, [host, hubId, id]);
  const check = useCallback(async () => watch.current?.check(), []);
  return { ...findings, check };
}
